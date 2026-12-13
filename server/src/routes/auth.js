import {Router} from 'express'
import {verifyUserCredentials} from '../data/users.js'
import {requireAuth} from '../middleware/auth.js'
import {loginRateLimiter} from '../middleware/rateLimit.js'

const router = Router()

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const {email, password} = req.body ?? {}
    const user = await verifyUserCredentials(email, password)
    const previousSession = req.sessionID
    await new Promise((resolve, reject) => {
      req.session.regenerate(error => error ? reject(error) : resolve())
    })
    req.session.user = user
    await new Promise((resolve, reject) => {
      req.session.save(error => error ? reject(error) : resolve())
    })
    req.app.get('io').in(`auth:${previousSession}`).disconnectSockets(true)
    res.json({user})
  }
  catch (error) {
    next(error)
  }
})

router.post('/logout', (req, res, next) => {
  if (!req.session) {
    return res.json({loggedOut: true})
  }
  const sessionId = req.sessionID
  return req.session.destroy((err) => {
    if (err) {
      return next(err)
    }
    req.app.get('io').in(`auth:${sessionId}`).disconnectSockets(true)
    res.clearCookie('tabletap.sid')
    return res.json({loggedOut: true})
  })
})

router.get('/me', requireAuth, (req, res) => {
  res.json({user: req.session.user})
})

export default router
