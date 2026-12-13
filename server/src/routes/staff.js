import {Router} from 'express'
import {
  createUser,
  getUserById,
  getUsersByRestaurant,
  setUserActive,
  updateUserRole
} from '../data/users.js'
import {requireRole} from '../middleware/auth.js'
import {BadInputError, ForbiddenError} from '../utils/validation.js'

const router = Router()

router.get('/', requireRole('manager'), async (req, res, next) => {
  try {
    const staff = await getUsersByRestaurant(req.session.user.restaurantId)
    res.json({staff})
  }
  catch (error) {
    next(error)
  }
})

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const user = await createUser({
      restaurantId: req.session.user.restaurantId,
      name: req.body?.name,
      email: req.body?.email,
      password: req.body?.password,
      role: req.body?.role
    })
    res.status(201).json({user})
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id/role', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getUserById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Staff member belongs to another restaurant')
    }
    if (existing._id === req.session.user._id && req.body?.role !== 'manager') {
      throw new BadInputError('Cannot change your own manager role')
    }
    const user = await updateUserRole(req.params.id, req.body?.role)
    req.app.get('io').in(`user:${user._id}`).disconnectSockets(true)
    res.json({user})
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id/status', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getUserById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Staff member belongs to another restaurant')
    }
    if (existing._id === req.session.user._id && req.body?.isActive === false) {
      throw new BadInputError('Cannot disable your own account')
    }
    const user = await setUserActive(req.params.id, req.body?.isActive)
    req.app.get('io').in(`user:${user._id}`).disconnectSockets(true)
    res.json({user})
  }
  catch (error) {
    next(error)
  }
})

export default router
