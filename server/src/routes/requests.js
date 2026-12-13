import {Router} from 'express'
import {
  acknowledgeServiceRequest,
  getOpenServiceRequests,
  getServiceRequestById
} from '../data/serviceRequests.js'
import {requireRole} from '../middleware/auth.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.get('/', requireRole('server', 'manager'), async (req, res, next) => {
  try {
    const requests = await getOpenServiceRequests(req.session.user.restaurantId)
    res.json({requests})
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id/ack', requireRole('server', 'manager'), async (req, res, next) => {
  try {
    const existing = await getServiceRequestById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Service request belongs to another restaurant')
    }
    const request = await acknowledgeServiceRequest(req.params.id)
    req.app.get('events').serviceAck(request)
    res.json({request})
  }
  catch (error) {
    next(error)
  }
})

export default router
