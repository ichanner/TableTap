import {Server} from 'socket.io'
import {config} from '../config/settings.js'
import {sessionMiddleware} from '../config/session.js'
import socketAuth from './auth.js'

function setupSockets(server) {
  const io = new Server(server, {
    cors: {origin: config.webOrigin, credentials: true},
    allowRequest: (req, done) => {
      done(null, !req.headers.origin || req.headers.origin === config.webOrigin)
    }
  })

  io.engine.use(sessionMiddleware)
  io.use(socketAuth)
  io.on('connection', socket => {
    const expires = new Date(socket.request.session.cookie.expires).getTime()
    const timer = setTimeout(() => socket.disconnect(true), Math.max(0, expires - Date.now()))
    timer.unref()
    socket.on('disconnect', () => clearTimeout(timer))
  })

  return io
}

export default setupSockets
