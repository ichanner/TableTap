import {ObjectId} from 'mongodb';
import {orders, serviceRequests, tables} from '../config/mongoCollections.js'
import {hashDel, hashSet} from '../config/redisConnection.js'
import {signTableToken} from '../utils/tableToken.js';
import {
  BadInputError,
  NotFoundError,
  checkEnum,
  checkId,
  checkString
} from '../utils/validation.js';

export const TABLE_STATUSES = ['available', 'occupied', 'bill_requested'];
const tableStatusHashKey = (restaurantId) => `tables:${restaurantId}`;

const pending = new Map()

export async function withTable(tableId, action) {
  const previous = pending.get(tableId) || Promise.resolve()
  const current = previous.then(action, action)
  pending.set(tableId, current)
  try {
    return await current
  }
  finally {
    if (pending.get(tableId) === current) pending.delete(tableId)
  }
}

const serializeTable = (doc) => ({
  _id: doc._id.toString(),
  restaurantId: doc.restaurantId.toString(),
  tableNumber: doc.tableNumber,
  capacity: doc.capacity,
  status: doc.status,
  visit: doc.visit ?? 0,
  token: doc.token
});

export const createTable = async ({restaurantId, tableNumber, capacity = 4}) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const cleanNumber = checkString(tableNumber, 'tableNumber', {max: 30})
  if (!Number.isSafeInteger(capacity) || capacity < 1) {
    throw new BadInputError('Capacity must be a positive whole number')
  }

  const col = await tables()

  const tableId = new ObjectId();
  const token = signTableToken({
    restaurantId: restObjId.toString(),
    tableId: tableId.toString(),
    tableNumber: cleanNumber
  });

  const newTable = {
    _id: tableId,
    restaurantId: restObjId,
    tableNumber: cleanNumber,
    capacity,
    status: 'available',
    token
  };

  try {
    await col.insertOne(newTable)
  }
  catch (error) {
    if (error.code === 11000) throw new BadInputError(`Table "${cleanNumber}" already exists`)
    throw error
  }

  await hashSet(tableStatusHashKey(restObjId.toString()), tableId.toString(), 'available');
  return serializeTable(newTable);
};

export const getTablesByRestaurant = async (restaurantId) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const col = await tables();
  const docs = await col.find({restaurantId: restObjId}).sort({tableNumber: 1}).toArray();
  return docs.map(serializeTable);
};

export const getTableById = async (tableId) => {
  const objId = checkId(String(tableId), 'tableId');
  const col = await tables();
  const doc = await col.findOne({_id: objId});
  if (!doc) {
    throw new NotFoundError('Table not found');
  }
  return serializeTable(doc);
};

export const updateTableStatus = async (tableId, status) => {
  const objId = checkId(String(tableId), 'tableId');
  const cleanStatus = checkEnum(status, TABLE_STATUSES, 'status');

  const col = await tables();
  const change = {$set: {status: cleanStatus}}
  if (cleanStatus === 'available') change.$inc = {visit: 1}
  const updated = await col.findOneAndUpdate(
    {_id: objId},
    change,
    {returnDocument: 'after'}
  );
  if (!updated) {
    throw new NotFoundError('Table not found');
  }

  await hashSet(tableStatusHashKey(updated.restaurantId.toString()), updated._id.toString(), cleanStatus);
  return serializeTable(updated);
};

export const deleteTable = async (tableId) => {
  const objId = checkId(String(tableId), 'tableId');
  const col = await tables();
  const [tickets, requests] = await Promise.all([orders(), serviceRequests()])
  const [order, request] = await Promise.all([
    tickets.findOne({tableId: objId, status: {$ne: 'closed'}}),
    requests.findOne({tableId: objId, status: 'open'})
  ])
  if (order || request) throw new BadInputError('Close this table before deleting it')

  const deleted = await col.findOneAndDelete({_id: objId, status: 'available'})
  if (!deleted) throw new BadInputError('This table is no longer available')
  await hashDel(tableStatusHashKey(deleted.restaurantId), objId.toString())
  return {deleted: true, _id: deleted._id.toString()};
};
