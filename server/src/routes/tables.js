import {Router} from 'express'
import QRCode from 'qrcode'
import {config} from '../config/settings.js'
import {closeTableOrders} from '../data/orders.js'
import {acknowledgeServiceRequest, getOpenServiceRequests} from '../data/serviceRequests.js'
import {
  createTable,
  deleteTable,
  getTableById,
  getTablesByRestaurant,
  withTable
} from '../data/tables.js'
import {requireRole} from '../middleware/auth.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.get('/', requireRole('manager', 'server'), async (req, res, next) => {
  try {
    const tables = await getTablesByRestaurant(req.session.user.restaurantId)
    res.json({tables})
  }
  catch (error) {
    next(error)
  }
})

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const table = await createTable({
      restaurantId: req.session.user.restaurantId,
      tableNumber: req.body?.tableNumber,
      capacity: req.body?.capacity
    })
    req.app.get('events').tablesChanged(table.restaurantId)
    res.status(201).json({table})
  }
  catch (error) {
    next(error)
  }
})

router.get('/:id/qr.png', requireRole('manager'), async (req, res, next) => {
  try {
    const table = await getTableById(req.params.id)
    if (table.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Table belongs to another restaurant')
    }
    const url = `${config.publicWebUrl}/t/${table.token}`
    const pngBuffer = await QRCode.toBuffer(url, {type: 'png', width: 320, margin: 2})
    res.set('Content-Type', 'image/png')
    res.send(pngBuffer)
  }
  catch (error) {
    next(error)
  }
})

router.delete('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const table = await getTableById(req.params.id)
    if (table.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Table belongs to another restaurant')
    }
    const result = await withTable(table._id, () => deleteTable(table._id))
    req.app.get('events').tablesChanged(table.restaurantId)
    res.json(result)
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id/close', requireRole('server', 'manager'), async (req, res, next) => {
  try {
    const table = await getTableById(req.params.id)
    if (table.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Table belongs to another restaurant')
    }
    await withTable(table._id, async () => {
      const {closedCount} = await closeTableOrders(req.params.id)
      const requests = await getOpenServiceRequests(table.restaurantId)
      for (const request of requests.filter(request => request.tableId === table._id)) {
        const acknowledged = await acknowledgeServiceRequest(request._id)
        req.app.get('events').serviceAck(acknowledged)
      }
      req.app.get('events').tableClosed(table.restaurantId, table._id, closedCount)
      res.json({
        tableId: table._id,
        status: 'available',
        closedCount
      })
    })
  }
  catch (error) {
    next(error)
  }
})

export default router
