import {Router} from 'express';
import {getFullMenu} from '../data/menu.js';
import {createOrder, getOrderById, getOrdersByTable} from '../data/orders.js';
import {getRestaurantById} from '../data/restaurants.js';
import {createServiceRequest} from '../data/serviceRequests.js';
import {getTableById} from '../data/tables.js';
import {verifyTableToken} from '../utils/tableToken.js';
import {ForbiddenError, NotFoundError} from '../utils/validation.js';

const router = Router();

const extractTableContext = (req) => {
  const token = req.query?.token ?? req.body?.token;
  return verifyTableToken(token);
};

router.get('/menu', async (req, res, next) => {
  try {
    const {restaurantId, tableId} = extractTableContext(req);
    const table = await getTableById(tableId);
    if (table.restaurantId !== restaurantId) {
      throw new NotFoundError('Table not found for this restaurant');
    }

    const [restaurant, menu, openOrders] = await Promise.all([
      getRestaurantById(restaurantId),
      getFullMenu(restaurantId),
      getOrdersByTable(tableId, {openOnly: true})
    ]);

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
      openOrders
    });
  } catch (error) {
    next(error);
  }
});

router.post('/orders', async (req, res, next) => {
  try {
    const {restaurantId, tableId, tableNumber} = extractTableContext(req);
    const {items, sessionId} = req.body ?? {};
    const order = await createOrder({
      restaurantId,
      tableId,
      tableNumber,
      items,
      sessionId
    });
    res.status(201).json({order});
  } catch (error) {
    next(error);
  }
});

router.get('/orders/:orderId', async (req, res, next) => {
  try {
    const {tableId} = extractTableContext(req);
    const order = await getOrderById(req.params.orderId);
    if (order.tableId !== tableId) {
      throw new ForbiddenError('Order does not belong to this table');
    }
    res.json({order});
  } catch (error) {
    next(error);
  }
});

router.post('/requests', async (req, res, next) => {
  try {
    const {restaurantId, tableId, tableNumber} = extractTableContext(req);
    const {type, note} = req.body ?? {};
    const request = await createServiceRequest({
      restaurantId,
      tableId,
      tableNumber,
      type,
      note
    });
    res.status(201).json({request});
  } catch (error) {
    next(error);
  }
});

export default router;
