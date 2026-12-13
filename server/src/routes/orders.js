import {Router} from 'express'
import {getOrderById, markOrderServed, updateOrderItemStatus} from '../data/orders.js'
import {requireRole} from '../middleware/auth.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.patch(
  '/:id/items/:itemId',
  requireRole('kitchen', 'manager', 'server'),
  async (req, res, next) => {
    try {
      const existing = await getOrderById(req.params.id)
      if (existing.restaurantId !== req.session.user.restaurantId) {
        throw new ForbiddenError('Order belongs to another restaurant')
      }
      const order = await updateOrderItemStatus(
        req.params.id,
        req.params.itemId,
        req.body?.status
      )
      req.app.get('events').orderUpdated(order)
      res.json({order})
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
    const order = await markOrderServed(req.params.id)
    req.app.get('events').orderUpdated(order)
    res.json({order})
  }
  catch (error) {
    next(error)
  }
})

export default router
