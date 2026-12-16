import {getUserById, STAFF_ROLES} from '../data/users.js'
import {readTableContext} from './diner.js'

async function socketAuth(socket, next) {
  try {
    const req = socket.request
    const {type, token} = socket.handshake.auth
    const expires = new Date(req.session?.cookie?.expires).getTime()
    if (!Number.isFinite(expires) || expires <= Date.now()) {
      return next(new Error('Unauthorized'))
    }

    if (type === 'staff') {
      const saved = req.session.user
      if (!saved?._id) return next(new Error('Unauthorized'))
      const user = await getUserById(saved._id)
      if (!user.isActive || !STAFF_ROLES.includes(user.role) ||
          user.restaurantId !== saved.restaurantId) {
        return next(new Error('Unauthorized'))
      }
      socket.data.staff = user
      await socket.join(`restaurant:${user.restaurantId}`)
      await socket.join(`user:${user._id}`)
    }
    else if (type === 'diner') {
      const {restaurantId, tableId, table} = await readTableContext(token)
      const visit = socket.handshake.auth.visit
      if (visit !== undefined && visit !== table.visit) return next(new Error('Table closed'))
      const diner = req.session.diners?.[tableId]
      if (!diner?.sessionId || diner.restaurantId !== restaurantId) {
        return next(new Error('Unauthorized'))
      }
      if ((diner.visit ?? 0) !== table.visit) return next(new Error('Table closed'))
      socket.data.diner = {...diner, tableId}
      await socket.join(`session:${diner.sessionId}`)
      await socket.join(`table:${tableId}`)
      await socket.join(`menu:${restaurantId}`)
    }
    else {
      return next(new Error('Unauthorized'))
    }

    await socket.join(`auth:${req.sessionID}`)
    next()
  }
  catch {
    next(new Error('Unauthorized'))
  }
}

export default socketAuth
