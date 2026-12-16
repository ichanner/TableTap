import {categories, menuItems} from '../config/mongoCollections.js';
import {cacheDel, cacheGet, cacheSet} from '../config/redisConnection.js';
import {
  BadInputError,
  NotFoundError,
  checkBoolean,
  checkId,
  checkIntegerCents,
  checkPositiveNumber,
  checkString,
  checkStringArray
} from '../utils/validation.js';

const MENU_CACHE_TTL_SECONDS = 3600;
const menuCacheKey = (restaurantId) => `menu:${restaurantId}`;

const serializeCategory = (doc) => ({
  _id: doc._id.toString(),
  restaurantId: doc.restaurantId.toString(),
  name: doc.name,
  sortOrder: doc.sortOrder
});

const serializeMenuItem = (doc) => ({
  _id: doc._id.toString(),
  restaurantId: doc.restaurantId.toString(),
  categoryId: doc.categoryId.toString(),
  name: doc.name,
  description: doc.description,
  price: doc.price,
  dietaryTags: doc.dietaryTags || [],
  modifiers: doc.modifiers || [],
  imageUrls: doc.imageUrls || null,
  isAvailable: doc.isAvailable
});

export const invalidateMenuCache = async (restaurantId) => {
  await cacheDel(menuCacheKey(String(restaurantId)));
};

export const getFullMenu = async (restaurantId) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const restIdStr = restObjId.toString();

  const cached = await cacheGet(menuCacheKey(restIdStr));
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch {
      /* ignore corrupt cache and query MongoDB */
    }
  }

  const [catCol, itemCol] = await Promise.all([categories(), menuItems()]);
  const [catDocs, itemDocs] = await Promise.all([
    catCol.find({restaurantId: restObjId}).sort({sortOrder: 1, name: 1}).toArray(),
    itemCol.find({restaurantId: restObjId}).sort({name: 1}).toArray()
  ]);

  const payload = {
    restaurantId: restIdStr,
    categories: catDocs.map(serializeCategory),
    items: itemDocs.map(serializeMenuItem)
  };

  await cacheSet(menuCacheKey(restIdStr), JSON.stringify(payload), MENU_CACHE_TTL_SECONDS);
  return payload;
};

export const createCategory = async ({restaurantId, name, sortOrder = 0}) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const cleanName = checkString(name, 'name', {min: 1, max: 80});
  const order = checkPositiveNumber(sortOrder, 'sortOrder', {allowZero: true});

  const col = await categories();
  const newCategory = {
    restaurantId: restObjId,
    name: cleanName,
    sortOrder: order
  };

  const result = await col.insertOne(newCategory);
  if (!result.acknowledged) {
    throw new Error('Could not create category');
  }

  await invalidateMenuCache(restObjId.toString());
  return serializeCategory({_id: result.insertedId, ...newCategory});
};

export const getCategoryById = async (categoryId) => {
  const catObjId = checkId(String(categoryId), 'categoryId');
  const col = await categories();
  const doc = await col.findOne({_id: catObjId});
  if (!doc) {
    throw new NotFoundError('Category not found');
  }
  return serializeCategory(doc);
};

export const updateCategory = async (categoryId, {name, sortOrder}) => {
  const catObjId = checkId(String(categoryId), 'categoryId');
  const updates = {};

  if (name !== undefined) {
    updates.name = checkString(name, 'name', {min: 1, max: 80});
  }
  if (sortOrder !== undefined) {
    updates.sortOrder = checkPositiveNumber(sortOrder, 'sortOrder', {allowZero: true});
  }
  if (Object.keys(updates).length === 0) {
    throw new BadInputError('No valid category fields provided to update');
  }

  const col = await categories();
  const updated = await col.findOneAndUpdate(
    {_id: catObjId},
    {$set: updates},
    {returnDocument: 'after'}
  );
  if (!updated) {
    throw new NotFoundError('Category not found');
  }

  await invalidateMenuCache(updated.restaurantId.toString());
  return serializeCategory(updated);
};

export const deleteCategory = async (categoryId) => {
  const catObjId = checkId(String(categoryId), 'categoryId');
  const [catCol, itemCol] = await Promise.all([categories(), menuItems()]);

  const existingItems = await itemCol.countDocuments({categoryId: catObjId});
  if (existingItems > 0) {
    throw new BadInputError('Cannot delete a category that still contains menu items');
  }

  const deleted = await catCol.findOneAndDelete({_id: catObjId});
  if (!deleted) {
    throw new NotFoundError('Category not found');
  }

  await invalidateMenuCache(deleted.restaurantId.toString());
  return {deleted: true, _id: deleted._id.toString()};
};

const normalizeModifiers = (modifiers) => {
  if (modifiers === undefined) return [];
  if (!Array.isArray(modifiers)) {
    throw new BadInputError('modifiers must be an array');
  }
  return modifiers.map((mod, idx) => {
    if (!mod || typeof mod !== 'object') {
      throw new BadInputError(`modifiers[${idx}] must be an object`);
    }
    const name = checkString(mod.name, `modifiers[${idx}].name`, {min: 1, max: 60});
    const options = checkStringArray(mod.options, `modifiers[${idx}].options`, {
      allowEmpty: false,
      maxItems: 20
    });
    return {name, options};
  });
};

export const createMenuItem = async ({
  restaurantId,
  categoryId,
  name,
  description = '',
  price,
  dietaryTags = [],
  modifiers = [],
  imageUrls = null,
  isAvailable = true
}) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const catObjId = checkId(String(categoryId), 'categoryId');
  const cleanName = checkString(name, 'name', {min: 1, max: 120});
  const cleanDescription = checkString(description, 'description', {max: 500, allowEmpty: true});
  const cleanPrice = checkIntegerCents(price, 'price');
  const cleanTags = checkStringArray(dietaryTags, 'dietaryTags', {allowEmpty: true, maxItems: 10});
  const cleanModifiers = normalizeModifiers(modifiers);
  const available = checkBoolean(isAvailable, 'isAvailable');

  const catCol = await categories();
  const cat = await catCol.findOne({_id: catObjId, restaurantId: restObjId});
  if (!cat) {
    throw new NotFoundError('Category not found for this restaurant');
  }

  const col = await menuItems();
  const newItem = {
    restaurantId: restObjId,
    categoryId: catObjId,
    name: cleanName,
    description: cleanDescription,
    price: cleanPrice,
    dietaryTags: cleanTags,
    modifiers: cleanModifiers,
    imageUrls,
    isAvailable: available
  };

  const result = await col.insertOne(newItem);
  if (!result.acknowledged) {
    throw new Error('Could not create menu item');
  }

  await invalidateMenuCache(restObjId.toString());
  return serializeMenuItem({_id: result.insertedId, ...newItem});
};

export const getMenuItemById = async (itemId) => {
  const objId = checkId(String(itemId), 'itemId');
  const col = await menuItems();
  const doc = await col.findOne({_id: objId});
  if (!doc) {
    throw new NotFoundError('Menu item not found');
  }
  return serializeMenuItem(doc);
};

export const updateMenuItem = async (itemId, updates) => {
  const objId = checkId(String(itemId), 'itemId');
  const fields = {};

  if (updates.categoryId !== undefined) {
    const [category, item] = await Promise.all([
      getCategoryById(updates.categoryId),
      getMenuItemById(itemId)
    ])
    if (category.restaurantId !== item.restaurantId) {
      throw new NotFoundError('Category not found for this restaurant')
    }
    fields.categoryId = checkId(category._id, 'categoryId')
  }
  if (updates.name !== undefined) {
    fields.name = checkString(updates.name, 'name', {min: 1, max: 120});
  }
  if (updates.description !== undefined) {
    fields.description = checkString(updates.description, 'description', {max: 500, allowEmpty: true});
  }
  if (updates.price !== undefined) {
    fields.price = checkIntegerCents(updates.price, 'price');
  }
  if (updates.dietaryTags !== undefined) {
    fields.dietaryTags = checkStringArray(updates.dietaryTags, 'dietaryTags', {allowEmpty: true, maxItems: 10});
  }
  if (updates.modifiers !== undefined) {
    fields.modifiers = normalizeModifiers(updates.modifiers);
  }
  if (updates.imageUrls !== undefined) {
    fields.imageUrls = updates.imageUrls;
  }
  if (updates.isAvailable !== undefined) {
    fields.isAvailable = checkBoolean(updates.isAvailable, 'isAvailable');
  }

  if (Object.keys(fields).length === 0) {
    throw new BadInputError('No valid menu item fields provided to update');
  }

  const col = await menuItems();
  const updated = await col.findOneAndUpdate(
    {_id: objId},
    {$set: fields},
    {returnDocument: 'after'}
  );
  if (!updated) {
    throw new NotFoundError('Menu item not found');
  }

  await invalidateMenuCache(updated.restaurantId.toString());
  return serializeMenuItem(updated);
};

export const toggleMenuItemAvailability = async (itemId, isAvailable) =>
  updateMenuItem(itemId, {isAvailable});

export const deleteMenuItem = async (itemId) => {
  const objId = checkId(String(itemId), 'itemId');
  const col = await menuItems();
  const deleted = await col.findOneAndDelete({_id: objId});
  if (!deleted) {
    throw new NotFoundError('Menu item not found');
  }

  await invalidateMenuCache(deleted.restaurantId.toString());
  return {deleted: true, _id: deleted._id.toString()};
};
