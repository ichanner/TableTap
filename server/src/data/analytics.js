import {orders} from '../config/mongoCollections.js';
import {cacheGet, cacheSet} from '../config/redisConnection.js';
import {BadInputError, checkId} from '../utils/validation.js';

const ANALYTICS_CACHE_TTL_SECONDS = 300;
const analyticsCacheKey = (restaurantId, days) => `analytics:${restaurantId}:${days}`;

export const getAnalytics = async (restaurantId, days = 14) => {
  const restObjId = checkId(String(restaurantId), 'restaurantId');
  const restIdStr = restObjId.toString();

  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > 90) {
    throw new BadInputError('days must be an integer between 1 and 90');
  }

  const cacheKey = analyticsCacheKey(restIdStr, days);
  const cached = await cacheGet(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch {
      /* ignore corrupt cache */
    }
  }

  const startDate = new Date();
  startDate.setUTCHours(0, 0, 0, 0);
  startDate.setUTCDate(startDate.getUTCDate() - (days - 1));

  const col = await orders();
  const [result] = await col
    .aggregate([
      {$match: {restaurantId: restObjId, createdAt: {$gte: startDate}}},
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalOrders: {$sum: 1},
                totalRevenueCents: {$sum: '$totalCents'}
              }
            }
          ],
          bestSellers: [
            {$unwind: '$items'},
            {
              $group: {
                _id: '$items.menuItemId',
                name: {$first: '$items.name'},
                quantitySold: {$sum: '$items.quantity'},
                revenueCents: {$sum: {$multiply: ['$items.unitPriceCents', '$items.quantity']}}
              }
            },
            {$sort: {quantitySold: -1, revenueCents: -1}},
            {$limit: 10},
            {
              $project: {
                _id: 0,
                menuItemId: {$toString: '$_id'},
                name: 1,
                quantitySold: 1,
                revenueCents: 1
              }
            }
          ],
          busiestHours: [
            {
              $group: {
                _id: {$hour: '$createdAt'},
                orderCount: {$sum: 1},
                revenueCents: {$sum: '$totalCents'}
              }
            },
            {$sort: {_id: 1}},
            {
              $project: {
                _id: 0,
                hour: '$_id',
                orderCount: 1,
                revenueCents: 1
              }
            }
          ],
          revenueByDay: [
            {
              $group: {
                _id: {$dateToString: {format: '%Y-%m-%d', date: '$createdAt'}},
                orderCount: {$sum: 1},
                revenueCents: {$sum: '$totalCents'}
              }
            },
            {$sort: {_id: 1}},
            {
              $project: {
                _id: 0,
                date: '$_id',
                orderCount: 1,
                revenueCents: 1
              }
            }
          ]
        }
      }
    ])
    .toArray();

  const rawSummary = result?.summary?.[0] || {totalOrders: 0, totalRevenueCents: 0};
  const totalOrders = rawSummary.totalOrders || 0;
  const totalRevenueCents = rawSummary.totalRevenueCents || 0;

  const payload = {
    days,
    summary: {
      totalOrders,
      totalRevenueCents,
      averageOrderCents: totalOrders > 0 ? Math.round(totalRevenueCents / totalOrders) : 0,
      averageDailyRevenueCents: Math.round(totalRevenueCents / days)
    },
    bestSellers: result?.bestSellers || [],
    busiestHours: result?.busiestHours || [],
    revenueByDay: result?.revenueByDay || []
  };

  await cacheSet(cacheKey, JSON.stringify(payload), ANALYTICS_CACHE_TTL_SECONDS);
  return payload;
};
