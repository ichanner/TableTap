import {Router} from 'express';
import {getKitchenOrders} from '../data/orders.js';
import {requireRole} from '../middleware/auth.js';

const router = Router();

router.get('/orders', requireRole('kitchen', 'manager'), async (req, res, next) => {
  try {
    const orders = await getKitchenOrders(req.session.user.restaurantId);
    res.json({orders});
  } catch (error) {
    next(error);
  }
});

export default router;
