import {Router} from 'express'
import {verifyUserCredentials} from '../data/users.js'
import {requireAuth} from '../middleware/auth.js'
import {loginRateLimiter} from '../middleware/rateLimit.js'

const router = Router()

async function changeStaff(req, res, user) {
  const previousSession = req.sessionID
  const diners = req.session.diners
  await new Promise((resolve, reject) => {
    req.session.regenerate(error => error ? reject(error) : resolve())
  })
  if (user) req.session.user = user
  if (diners) req.session.diners = diners
  if (user || diners) {
    await new Promise((resolve, reject) => {
      req.session.save(error => error ? reject(error) : resolve())
    })
  }
  else {
    res.clearCookie('tabletap.sid')
  }
  res.once('finish', () => {
    req.app.get('io').in(`auth:${previousSession}`).disconnectSockets(true)
  })
}

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const {email, password} = req.body ?? {}
    const user = await verifyUserCredentials(email, password)
    await changeStaff(req, res, user)
    res.json({user})
  }
  catch (error) {
    next(error)
  }
})

router.post('/logout', async (req, res, next) => {
  try {
    await changeStaff(req, res, null)
    res.json({loggedOut: true})
  }
  catch (error) {
    next(error)
  }
})

router.get('/me', requireAuth, (req, res) => {
  res.json({user: req.session.user})
})

export default router
