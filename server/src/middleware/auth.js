import {sessionMiddleware} from '../config/session.js'
import {getUserById, STAFF_ROLES} from '../data/users.js'
import {ForbiddenError, UnauthorizedError} from '../utils/validation.js'

export const createSessionMiddleware = () => sessionMiddleware

export const requireAuth = async (req, res, next) => {
  const saved = req.session?.user
  if (!saved) return next(new UnauthorizedError('Please sign in to continue'))
  try {
    const user = await getUserById(saved._id)
    if (!user.isActive || !STAFF_ROLES.includes(user.role) || user.restaurantId !== saved.restaurantId) {
      delete req.session.user
      return next(new UnauthorizedError('Please sign in again'))
    }
    req.session.user = user
    next()
  }
  catch (error) {
    if (error.status === 404) {
      delete req.session.user
      return next(new UnauthorizedError('Please sign in again'))
    }
    next(error)
  }
}

export const requireRole = (...roles) => [requireAuth, (req, res, next) => {
  if (!roles.includes(req.session.user.role)) {
    return next(new ForbiddenError('You do not have permission to access this resource'))
  }
  next()
}]
