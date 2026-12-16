import {Router} from 'express'
import {withTable} from '../data/tables.js'
import {getOrderById, getOrderHistory, markOrderServed, updateOrderItemStatus} from '../data/orders.js'
import {requireRole} from '../middleware/auth.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.get('/', requireRole('manager'), async (req, res, next) => {
  try {
    const page = req.query?.page ? Number(req.query.page) : 1
    const limit = req.query?.limit ? Number(req.query.limit) : 15
    const result = await getOrderHistory(req.session.user.restaurantId, {
      from: req.query?.from,
      to: req.query?.to,
      page,
      limit
    })
    res.json(result)
  }
  catch (error) {
    next(error)
  }
})

router.patch(
  '/:id/items/:itemId',
  requireRole('kitchen', 'manager', 'server'),
  async (req, res, next) => {
    try {
      const existing = await getOrderById(req.params.id)
      if (existing.restaurantId !== req.session.user.restaurantId) {
        throw new ForbiddenError('Order belongs to another restaurant')
      }
      await withTable(existing.tableId, async () => {
        const order = await updateOrderItemStatus(
          req.params.id,
          req.params.itemId,
          req.body?.status
        )
        req.app.get('events').orderUpdated(order)
        res.json({order})
      })
    }
    catch (error) {
      next(error)
    }
  }
)

router.patch('/:id/served', requireRole('server', 'manager'), async (req, res, next) => {
  try {
    const existing = await getOrderById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Order belongs to another restaurant')
    }
    await withTable(existing.tableId, async () => {
      const order = await markOrderServed(req.params.id)
      req.app.get('events').orderUpdated(order)
      res.json({order})
    })
  }
  catch (error) {
    next(error)
  }
})

export default router
