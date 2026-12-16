import {serviceRequests, tables} from '../config/mongoCollections.js';
import {updateTableStatus} from './tables.js';
import {
  NotFoundError,
  HttpError,
  checkEnum,
  checkId,
  checkString
} from '../utils/validation.js';

export const REQUEST_TYPES = ['call_server', 'request_bill'];
export const REQUEST_STATUSES = ['open', 'acknowledged'];

const serializeRequest = (doc) => ({
  _id: doc._id.toString(),
  restaurantId: doc.restaurantId.toString(),
  tableId: doc.tableId.toString(),
  tableNumber: doc.tableNumber,
  type: doc.type,
  note: doc.note || '',
  status: doc.status,
  createdAt: doc.createdAt,
  acknowledgedAt: doc.acknowledgedAt || null
});

export const createServiceRequest = async ({restaurantId, tableId, tableNumber, type, visit, note = ''}) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const tblObjId = checkId(String(tableId), 'tableId');
  const cleanTableNumber = checkString(String(tableNumber), 'tableNumber', {min: 1, max: 30});
  const cleanType = checkEnum(type, REQUEST_TYPES, 'type');
  const cleanNote = checkString(note, 'note', {max: 200, allowEmpty: true});

  const tblCol = await tables();
  const tableDoc = await tblCol.findOne({_id: tblObjId, restaurantId: restObjId});
  if (!tableDoc) {
    throw new NotFoundError('Table not found for this restaurant');
  }
  if (visit !== (tableDoc.visit ?? 0)) throw new HttpError(409, 'This table was closed. Scan the QR code again.')

  const col = await serviceRequests();
  const filter = {tableId: tblObjId, type: cleanType}
  if (cleanType !== 'request_bill' || tableDoc.status !== 'bill_requested') {
    filter.status = 'open'
  }
  const existing = await col.findOne(filter, {sort: {_id: -1}})
  if (existing) return {request: serializeRequest(existing), created: false}

  const newRequest = {
    restaurantId: restObjId,
    tableId: tblObjId,
    tableNumber: cleanTableNumber,
    type: cleanType,
    note: cleanNote,
    status: 'open',
    createdAt: new Date(),
    acknowledgedAt: null
  };

  const result = await col.insertOne(newRequest);
  if (!result.acknowledged) {
    throw new Error('Could not create service request');
  }

  if (cleanType === 'request_bill') {
    await updateTableStatus(tblObjId.toString(), 'bill_requested');
  }

  return {request: serializeRequest(newRequest), created: true}
};

export async function openRequestTypes(tableId) {
  const col = await serviceRequests()
  return col.distinct('type', {tableId: checkId(tableId, 'tableId'), status: 'open'})
}

export const getOpenServiceRequests = async (restaurantId) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const col = await serviceRequests();
  const docs = await col
    .find({restaurantId: restObjId, status: 'open'})
    .sort({createdAt: 1})
    .toArray();
  return docs.map(serializeRequest);
};

export const getServiceRequestById = async (requestId) => {
  const objId = checkId(String(requestId), 'requestId');
  const col = await serviceRequests();
  const doc = await col.findOne({_id: objId});
  if (!doc) {
    throw new NotFoundError('Service request not found');
  }
  return serializeRequest(doc);
};

export const acknowledgeServiceRequest = async (requestId) => {
  const objId = checkId(String(requestId), 'requestId');
  const col = await serviceRequests();
  const updated = await col.findOneAndUpdate(
    {_id: objId},
    {$set: {status: 'acknowledged', acknowledgedAt: new Date()}},
    {returnDocument: 'after'}
  );
  if (!updated) {
    throw new NotFoundError('Service request not found');
  }
  return serializeRequest(updated);
};
