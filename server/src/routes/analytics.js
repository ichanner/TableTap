import {Router} from 'express';
import {getAnalytics} from '../data/analytics.js';
import {requireRole} from '../middleware/auth.js';
import {BadInputError} from '../utils/validation.js';

const router = Router();

router.get('/', requireRole('manager'), async (req, res, next) => {
  try {
    const rawDays = req.query?.days;
    const days = rawDays !== undefined ? Number(rawDays) : 14;
    if (!Number.isInteger(days)) {
      throw new BadInputError('days query parameter must be an integer');
    }
    const analytics = await getAnalytics(req.session.user.restaurantId, days);
    res.json(analytics);
  } catch (error) {
    next(error);
  }
});

export default router;
