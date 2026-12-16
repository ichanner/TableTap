import {randomUUID} from 'node:crypto'
import {getTableById} from '../data/tables.js'
import {verifyTableToken} from '../utils/tableToken.js'
import {ForbiddenError} from '../utils/validation.js'

export async function readTableContext(token) {
  const identity = verifyTableToken(token)
  const table = await getTableById(identity.tableId)
  if (table.restaurantId !== identity.restaurantId || table.token !== token.trim()) {
    throw new ForbiddenError('This table code is no longer valid')
  }
  return {...identity, tableNumber: table.tableNumber, table}
}

export async function getDinerContext(req) {
  const token = req.query?.token ?? req.body?.token
  const context = await readTableContext(token)
  const current = req.session.diners?.[context.tableId]

  const visit = context.table.visit
  if (current?.restaurantId === context.restaurantId && current.sessionId && (current.visit ?? 0) === visit) {
    return {...context, sessionId: current.sessionId}
  }

  const sessionId = randomUUID()
  req.session.diners = {
    ...req.session.diners,
    [context.tableId]: {restaurantId: context.restaurantId, sessionId, visit}
  }
  await new Promise((resolve, reject) => {
    req.session.save(error => error ? reject(error) : resolve())
  })
  return {...context, sessionId}
}
