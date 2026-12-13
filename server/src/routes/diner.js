import {Router} from 'express'
import {getFullMenu} from '../data/menu.js'
import {createOrder, getOrderById, getOrdersByTable} from '../data/orders.js'
import {getRestaurantById} from '../data/restaurants.js'
import {createServiceRequest} from '../data/serviceRequests.js'
import {getDinerContext} from '../realtime/diner.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.get('/menu', async (req, res, next) => {
  try {
    const {restaurantId, tableId, table, sessionId} = await getDinerContext(req)

    const [restaurant, menu, openOrders] = await Promise.all([
      getRestaurantById(restaurantId),
      getFullMenu(restaurantId),
      getOrdersByTable(tableId, {openOnly: true})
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
        status: table.status
      },
      categories: menu.categories,
      items: menu.items,
      openOrders,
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
    const {items} = req.body ?? {}
    const order = await createOrder({
      restaurantId,
      tableId,
      tableNumber,
      items,
      sessionId
    })
    req.app.get('events').orderNew(order)
    res.status(201).json({order})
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
    const {type, note} = req.body ?? {}
    const request = await createServiceRequest({
      restaurantId,
      tableId,
      tableNumber,
      type,
      note
    })
    req.app.get('events').serviceRequest(request)
    res.status(201).json({request})
  }
  catch (error) {
    next(error)
  }
})

export default router
