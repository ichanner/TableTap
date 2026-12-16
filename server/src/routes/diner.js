import {Router} from 'express'
import {withTable} from '../data/tables.js'
import {getFullMenu} from '../data/menu.js'
import {createOrder, getOrderById, getOrdersByTable} from '../data/orders.js'
import {getRestaurantById} from '../data/restaurants.js'
import {createServiceRequest, openRequestTypes} from '../data/serviceRequests.js'
import {getDinerContext} from '../realtime/diner.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.get('/menu', async (req, res, next) => {
  try {
    const {restaurantId, tableId, table, sessionId} = await getDinerContext(req)

    const [restaurant, menu, openOrders, openRequests] = await Promise.all([
      getRestaurantById(restaurantId),
      getFullMenu(restaurantId),
      getOrdersByTable(tableId, {openOnly: true}),
      openRequestTypes(tableId)
    ])

    res.json({
      restaurant: {
        _id: restaurant._id,
        name: restaurant.name,
        currency: restaurant.currency
      },
      table: {
        _id: table._id,
        tableNumber: table.tableNumber,
        status: table.status,
        visit: table.visit
      },
      categories: menu.categories,
      items: menu.items,
      openOrders: openOrders.filter(order => order.sessionId === sessionId),
      openRequests,
      sessionId
    })
  }
  catch (error) {
    next(error)
  }
})

router.post('/orders', async (req, res, next) => {
  try {
    const {restaurantId, tableId, tableNumber, sessionId} = await getDinerContext(req)
    const {items, visit, requestId} = req.body ?? {}
    await withTable(tableId, async () => {
      const {order, created} = await createOrder({
        restaurantId,
        tableId,
        tableNumber,
        items,
        visit,
        requestId,
        sessionId
      })
      if (created) req.app.get('events').orderNew(order)
      res.status(created ? 201 : 200).json({order})
    })
  }
  catch (error) {
    next(error)
  }
})

router.get('/orders/:orderId', async (req, res, next) => {
  try {
    const {tableId} = await getDinerContext(req)
    const order = await getOrderById(req.params.orderId)
    if (order.tableId !== tableId) {
      throw new ForbiddenError('Order does not belong to this table')
    }
    res.json({order})
  }
  catch (error) {
    next(error)
  }
})

router.post('/requests', async (req, res, next) => {
  try {
    const {restaurantId, tableId, tableNumber} = await getDinerContext(req)
    const {type, note, visit} = req.body ?? {}
    await withTable(tableId, async () => {
      const {request, created} = await createServiceRequest({
        restaurantId,
        tableId,
        tableNumber,
        type,
        visit,
        note
      })
      if (created) req.app.get('events').serviceRequest(request)
      res.status(created ? 201 : 200).json({request})
    })
  }
  catch (error) {
    next(error)
  }
})

export default router
