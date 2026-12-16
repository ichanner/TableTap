import {createHash} from 'node:crypto'
import {ObjectId} from 'mongodb'
import {menuItems, orders, tables} from '../config/mongoCollections.js';
import {listDel, listPush, listRange, listRemove} from '../config/redisConnection.js';
import {updateTableStatus} from './tables.js';
import {
  BadInputError,
  HttpError,
  NotFoundError,
  checkEnum,
  checkId,
  checkString
} from '../utils/validation.js';

export const ITEM_STATUSES = ['received', 'preparing', 'ready', 'served'];
export const ORDER_STATUSES = ['received', 'preparing', 'ready', 'served', 'closed'];
const OPEN_KITCHEN_STATUSES = ['received', 'preparing', 'ready'];

const kitchenQueueKey = (restaurantId) => `kitchen:queue:${restaurantId}`;

export const deriveOrderStatus = (items, currentStatus = 'received') => {
  if (currentStatus === 'closed') return 'closed';
  if (!Array.isArray(items) || items.length === 0) return 'received';

  const statuses = items.map((item) => item.status);
  if (statuses.every((s) => s === 'served')) return 'served';
  if (statuses.every((s) => s === 'ready' || s === 'served')) return 'ready';
  if (statuses.some((s) => s === 'preparing' || s === 'ready' || s === 'served')) {
    return 'preparing';
  }
  return 'received';
};

const serializeOrder = (doc) => ({
  _id: doc._id.toString(),
  restaurantId: doc.restaurantId.toString(),
  tableId: doc.tableId.toString(),
  tableNumber: doc.tableNumber,
  sessionId: doc.sessionId || null,
  requestId: doc.requestId,
  status: doc.status,
  totalCents: doc.totalCents,
  items: (doc.items || []).map((item) => ({
    _id: item._id.toString(),
    menuItemId: item.menuItemId.toString(),
    name: item.name,
    unitPriceCents: item.unitPriceCents,
    quantity: item.quantity,
    modifiers: item.modifiers || [],
    notes: item.notes || '',
    status: item.status
  })),
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt
});

const normalizeSelectedModifiers = (rawModifiers, index) => {
  if (rawModifiers === undefined || rawModifiers === null) return [];
  if (!Array.isArray(rawModifiers)) {
    throw new BadInputError(`items[${index}].modifiers must be an array`);
  }
  return rawModifiers.map((mod, mIdx) => {
    if (typeof mod === 'string') {
      return checkString(mod, `items[${index}].modifiers[${mIdx}]`, {min: 1, max: 100});
    }
    if (mod && typeof mod === 'object') {
      const name = checkString(mod.name, `items[${index}].modifiers[${mIdx}].name`, {min: 1, max: 60});
      const option = checkString(mod.option, `items[${index}].modifiers[${mIdx}].option`, {min: 1, max: 80});
      return {name, option};
    }
    throw new BadInputError(`Invalid modifier at items[${index}].modifiers[${mIdx}]`);
  });
};

const syncKitchenQueue = async (restaurantIdStr, mongoOrderIds) => {
  const key = kitchenQueueKey(restaurantIdStr);
  const cachedIds = await listRange(key);

  const matches =
    Array.isArray(cachedIds) &&
    cachedIds.length === mongoOrderIds.length &&
    cachedIds.every((id, idx) => id === mongoOrderIds[idx]);

  if (!matches) {
    await listDel(key);
    for (const id of mongoOrderIds) {
      await listPush(key, id);
    }
  }
};

export const createOrder = async ({restaurantId, tableId, tableNumber, items, sessionId, visit, requestId}) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const tblObjId = checkId(String(tableId), 'tableId');
  const cleanTableNumber = checkString(String(tableNumber), 'tableNumber', {min: 1, max: 30});
  const cleanSessionId = checkString(sessionId, 'sessionId', {max: 120})
  const key = checkString(requestId, 'requestId', {max: 100})

  if (!Array.isArray(items) || items.length === 0) {
    throw new BadInputError('Order must contain at least one item');
  }
  if (items.length > 50) {
    throw new BadInputError('Order cannot contain more than 50 line items');
  }

  const normalizedRequests = items.map((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      throw new BadInputError(`items[${idx}] must be an object`);
    }
    const menuItemObjId = checkId(entry.menuItemId, `items[${idx}].menuItemId`);
    const qty = entry.quantity;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new BadInputError(`items[${idx}].quantity must be an integer between 1 and 99`);
    }
    const modifiers = normalizeSelectedModifiers(entry.modifiers, idx);
    const notes =
      entry.notes !== undefined
        ? checkString(entry.notes, `items[${idx}].notes`, {max: 200, allowEmpty: true})
        : '';

    return {menuItemObjId, quantity: qty, modifiers, notes, expectedPrice: entry.expectedPrice}
  });

  const [tblCol, menuCol, orderCol] = await Promise.all([tables(), menuItems(), orders()]);

  const tableDoc = await tblCol.findOne({_id: tblObjId, restaurantId: restObjId});
  if (!tableDoc) {
    throw new NotFoundError('Table not found for this restaurant');
  }

  if (visit !== (tableDoc.visit ?? 0)) throw new HttpError(409, 'This table was closed. Scan the QR code again.')

  const fingerprint = createHash('sha256').update(JSON.stringify(normalizedRequests)).digest('hex')
  const previous = await orderCol.findOne({tableId: tblObjId, sessionId: cleanSessionId, requestId: key})
  if (previous) {
    if (previous.fingerprint !== fingerprint) throw new HttpError(409, 'This order was already submitted with different items')
    return {order: serializeOrder(previous), created: false}
  }

  const uniqueIds = [...new Set(normalizedRequests.map((r) => r.menuItemObjId.toString()))].map(
    (id) => new ObjectId(id)
  );
  const menuDocs = await menuCol
    .find({_id: {$in: uniqueIds}, restaurantId: restObjId})
    .toArray();
  const menuById = new Map(menuDocs.map((doc) => [doc._id.toString(), doc]));

  let totalCents = 0;
  const embeddedItems = normalizedRequests.map((reqItem) => {
    const menuDoc = menuById.get(reqItem.menuItemObjId.toString());
    if (!menuDoc) {
      throw new NotFoundError(`Menu item ${reqItem.menuItemObjId.toString()} not found`);
    }
    if (!menuDoc.isAvailable) {
      throw new BadInputError(`"${menuDoc.name}" is currently sold out`);
    }

    if (reqItem.expectedPrice !== undefined && reqItem.expectedPrice !== menuDoc.price) {
      throw new HttpError(409, `The price of ${menuDoc.name} changed. Review your cart.`)
    }

    totalCents += menuDoc.price * reqItem.quantity
    return {
      _id: new ObjectId(),
      menuItemId: menuDoc._id,
      name: menuDoc.name,
      unitPriceCents: menuDoc.price,
      quantity: reqItem.quantity,
      modifiers: reqItem.modifiers,
      notes: reqItem.notes,
      status: 'received'
    };
  });

  const now = new Date();
  const newOrder = {
    restaurantId: restObjId,
    tableId: tblObjId,
    tableNumber: cleanTableNumber,
    sessionId: cleanSessionId,
    requestId: key,
    fingerprint,
    status: 'received',
    totalCents,
    items: embeddedItems,
    createdAt: now,
    updatedAt: now
  };

  const result = await orderCol.insertOne(newOrder);
  if (!result.acknowledged) {
    throw new Error('Could not create order');
  }

  const orderIdStr = result.insertedId.toString();
  await listPush(kitchenQueueKey(restObjId.toString()), orderIdStr);

  if (tableDoc.status === 'available') {
    await updateTableStatus(tblObjId.toString(), 'occupied');
  }

  return {order: serializeOrder(newOrder), created: true}
};

export const getOrderById = async (orderId) => {
  const objId = checkId(String(orderId), 'orderId');
  const col = await orders();
  const doc = await col.findOne({_id: objId});
  if (!doc) {
    throw new NotFoundError('Order not found');
  }
  return serializeOrder(doc);
};

export const getKitchenOrders = async (restaurantId) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const col = await orders();
  const docs = await col
    .find({restaurantId: restObjId, status: {$in: OPEN_KITCHEN_STATUSES}})
    .sort({createdAt: 1})
    .toArray();

  const mongoIds = docs.map((d) => d._id.toString());
  await syncKitchenQueue(restObjId.toString(), mongoIds);

  return docs.map(serializeOrder);
};

export const getOrdersByTable = async (tableId, {openOnly = false} = {}) => {
  const tblObjId = checkId(String(tableId), 'tableId');
  const col = await orders();
  const filter = openOnly
    ? {tableId: tblObjId, status: {$ne: 'closed'}}
    : {tableId: tblObjId};
  const docs = await col.find(filter).sort({createdAt: 1}).toArray();
  return docs.map(serializeOrder);
};

export const getOpenOrdersByRestaurant = async (restaurantId) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const col = await orders();
  const docs = await col
    .find({restaurantId: restObjId, status: {$ne: 'closed'}})
    .sort({createdAt: 1})
    .toArray();
  return docs.map(serializeOrder);
};

export const markOrderServed = async (orderId) => {
  const orderObjId = checkId(String(orderId), 'orderId');
  const col = await orders();
  const updated = await col.findOneAndUpdate(
    {_id: orderObjId, status: 'ready'},
    {$set: {'items.$[].status': 'served', status: 'served', updatedAt: new Date()}},
    {returnDocument: 'after'}
  )
  if (!updated) throw new BadInputError('Only ready orders can be served')

  await listRemove(kitchenQueueKey(updated.restaurantId.toString()), orderObjId.toString())
  return serializeOrder(updated);
};

export const updateOrderItemStatus = async (orderId, itemId, newStatus) => {
  const orderObjId = checkId(String(orderId), 'orderId');
  const itemObjId = checkId(String(itemId), 'itemId');
  const cleanStatus = checkEnum(newStatus, ITEM_STATUSES, 'status');

  const col = await orders();
  const existing = await col.findOne({_id: orderObjId});
  if (!existing) {
    throw new NotFoundError('Order not found');
  }
  if (existing.status === 'closed') {
    throw new BadInputError('Cannot update items on a closed order');
  }

  let foundItem = false;
  const updatedItems = existing.items.map((item) => {
    if (item._id.toString() === itemObjId.toString()) {
      const next = {received: 'preparing', preparing: 'ready'}
      if (next[item.status] !== cleanStatus) {
        throw new BadInputError('This item cannot move to that status')
      }
      foundItem = true
      return {...item, status: cleanStatus};
    }
    return item;
  });

  if (!foundItem) {
    throw new NotFoundError('Order item not found');
  }

  const nextOrderStatus = deriveOrderStatus(updatedItems, existing.status);
  const updated = await col.findOneAndUpdate(
    {_id: orderObjId, items: existing.items, status: existing.status},
    {
      $set: {
        items: updatedItems,
        status: nextOrderStatus,
        updatedAt: new Date()
      }
    },
    {returnDocument: 'after'}
  );

  if (!updated) {
    throw new BadInputError('This ticket changed. Refresh and try again.')
  }

  return serializeOrder(updated);
};

export const closeTableOrders = async (tableId) => {
  const tblObjId = checkId(String(tableId), 'tableId');
  const col = await orders();
  const openDocs = await col
    .find({tableId: tblObjId, status: {$ne: 'closed'}})
    .toArray();

  if (openDocs.length > 0) {
    const restIdStr = openDocs[0].restaurantId.toString();
    await col.updateMany(
      {tableId: tblObjId, status: {$ne: 'closed'}},
      {$set: {status: 'closed', updatedAt: new Date()}}
    );
    for (const doc of openDocs) {
      await listRemove(kitchenQueueKey(restIdStr), doc._id.toString());
    }
  }

  await updateTableStatus(tblObjId.toString(), 'available');
  return {closedCount: openDocs.length};
};

export const getOrderHistory = async (restaurantId, {from, to, page = 1, limit = 15} = {}) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const safeLimit = Number.isInteger(limit) && limit >= 1 && limit <= 100 ? limit : 15;

  const filter = {restaurantId: restObjId};
  if (from || to) {
    filter.createdAt = {};
    if (from) {
      const start = new Date(from);
      if (Number.isNaN(start.getTime())) throw new BadInputError('Invalid from date');
      filter.createdAt.$gte = start;
    }
    if (to) {
      const end = new Date(to);
      if (Number.isNaN(end.getTime())) throw new BadInputError('Invalid to date');
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) end.setUTCHours(23, 59, 59, 999)
      filter.createdAt.$lte = end;
    }
  }

  const col = await orders();
  const [total, docs] = await Promise.all([
    col.countDocuments(filter),
    col
      .find(filter)
      .sort({createdAt: -1, _id: -1})
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .toArray()
  ]);

  return {
    orders: docs.map(serializeOrder),
    total,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(total / safeLimit))
  };
};
