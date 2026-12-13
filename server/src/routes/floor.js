import {Router} from 'express';
import {getOpenOrdersByRestaurant} from '../data/orders.js';
import {getOpenServiceRequests} from '../data/serviceRequests.js';
import {getTablesByRestaurant} from '../data/tables.js';
import {requireRole} from '../middleware/auth.js';

const router = Router();

router.get('/', requireRole('server', 'manager'), async (req, res, next) => {
  try {
    const restaurantId = req.session.user.restaurantId;
    const [tables, openOrders, requests] = await Promise.all([
      getTablesByRestaurant(restaurantId),
      getOpenOrdersByRestaurant(restaurantId),
      getOpenServiceRequests(restaurantId)
    ]);

    const ordersByTable = new Map();
    for (const order of openOrders) {
      const list = ordersByTable.get(order.tableId) || [];
      list.push(order);
      ordersByTable.set(order.tableId, list);
    }

    const enrichedTables = tables.map((table) => ({
      ...table,
      openOrders: ordersByTable.get(table._id) || []
    }));

    res.json({
      tables: enrichedTables,
      requests
    });
  } catch (error) {
    next(error);
  }
});

export default router;
