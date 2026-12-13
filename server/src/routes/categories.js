import {Router} from 'express'
import {
  createCategory,
  deleteCategory,
  getCategoryById,
  updateCategory
} from '../data/menu.js'
import {requireRole} from '../middleware/auth.js'
import {ForbiddenError} from '../utils/validation.js'

const router = Router()

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const category = await createCategory({
      restaurantId: req.session.user.restaurantId,
      name: req.body?.name,
      sortOrder: req.body?.sortOrder
    })
    req.app.get('events').menuUpdated(category.restaurantId, {entity: 'category', action: 'created', category})
    res.status(201).json({category})
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getCategoryById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Category belongs to another restaurant')
    }
    const category = await updateCategory(req.params.id, req.body ?? {})
    req.app.get('events').menuUpdated(category.restaurantId, {entity: 'category', action: 'updated', category})
    res.json({category})
  }
  catch (error) {
    next(error)
  }
})

router.delete('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getCategoryById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Category belongs to another restaurant')
    }
    const result = await deleteCategory(req.params.id)
    req.app.get('events').menuUpdated(existing.restaurantId, {entity: 'category', action: 'deleted', id: existing._id})
    res.json(result)
  }
  catch (error) {
    next(error)
  }
})

export default router
