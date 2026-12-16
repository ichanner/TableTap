import http from 'http'
import path from 'path'
import express from 'express'
import cors from 'cors'
import {config} from './config/settings.js'
import {dbConnection} from './config/mongoConnection.js'
import {connectRedis} from './config/redisConnection.js'
import {sessionMiddleware} from './config/session.js'
import analyticsRoutes from './routes/analytics.js'
import authRoutes from './routes/auth.js'
import categoriesRoutes from './routes/categories.js'
import dinerRoutes from './routes/diner.js'
import floorRoutes from './routes/floor.js'
import kitchenRoutes from './routes/kitchen.js'
import menuItemsRoutes from './routes/menuItems.js'
import ordersRoutes from './routes/orders.js'
import requestsRoutes from './routes/requests.js'
import staffRoutes from './routes/staff.js'
import tablesRoutes from './routes/tables.js'
import setupSockets from './realtime/index.js'
import createEvents from './realtime/events.js'

const app = express()

app.set('trust proxy', 1)
app.use(cors({origin: config.webOrigin, credentials: true}))
app.use(express.json({limit: '1mb'}))
app.use(sessionMiddleware)
app.use('/uploads', express.static(path.join(config.serverRoot, config.uploadDir)))

app.get('/api/health', (req, res) => {
  res.json({status: 'ok'})
})

app.use('/api/auth', authRoutes)
app.use('/api/diner', dinerRoutes)
app.use('/api/kitchen', kitchenRoutes)
app.use('/api/orders', ordersRoutes)
app.use('/api/floor', floorRoutes)
app.use('/api/tables', tablesRoutes)
app.use('/api/requests', requestsRoutes)
app.use('/api/categories', categoriesRoutes)
app.use('/api/menu-items', menuItemsRoutes)
app.use('/api/staff', staffRoutes)
app.use('/api/analytics', analyticsRoutes)

app.use((req, res) => {
  res.status(404).json({error: 'Route not found'})
})

app.use((error, req, res, next) => {
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({error: 'Choose an image under 5 MB'})
  }
  const status = error.status || 500
  if (status >= 500) {
    console.log(`Request failed: ${error.message}`)
  }
  res.status(status).json({error: status >= 500 ? 'Something went wrong on the server' : error.message})
})

const start = async () => {
  const db = await dbConnection()
  await db.collection('tables').createIndex({restaurantId: 1, tableNumber: 1}, {unique: true})
  await db.collection('orders').createIndex(
    {tableId: 1, sessionId: 1, requestId: 1},
    {unique: true, partialFilterExpression: {requestId: {$exists: true}}}
  )
  console.log(`Connected to MongoDB database "${config.databaseName}"`)
  await connectRedis()

  const server = http.createServer(app)
  const io = setupSockets(server)
  app.set('io', io)
  app.set('events', createEvents(io))

  server.listen(config.port, () => {
    console.log(`TableTap API listening on port ${config.port}`)
  })
}

start().catch((error) => {
  console.error(`Startup error: ${error.message}`)
  process.exit(1)
})

export default app
