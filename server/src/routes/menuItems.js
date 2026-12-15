import {Router} from 'express'
import multer from 'multer'
import {
  createMenuItem,
  deleteMenuItem,
  getFullMenu,
  getMenuItemById,
  updateMenuItem
} from '../data/menu.js'
import {requireRole} from '../middleware/auth.js'
import {processMenuItemImage} from '../utils/imageProcessor.js'
import {BadInputError, ForbiddenError} from '../utils/validation.js'

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024},
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new BadInputError('Only JPEG, PNG, and WebP images are allowed'))
    }
    return cb(null, true)
  }
})

const router = Router()

router.get('/', requireRole('manager', 'kitchen', 'server'), async (req, res, next) => {
  try {
    const menu = await getFullMenu(req.session.user.restaurantId)
    res.json(menu)
  }
  catch (error) {
    next(error)
  }
})

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const item = await createMenuItem({
      ...(req.body ?? {}),
      restaurantId: req.session.user.restaurantId
    })
    req.app.get('events').menuUpdated(item.restaurantId, {entity: 'item', action: 'created', item})
    res.status(201).json({item})
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getMenuItemById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Menu item belongs to another restaurant')
    }
    const item = await updateMenuItem(req.params.id, req.body ?? {})
    req.app.get('events').menuUpdated(item.restaurantId, {entity: 'item', action: 'updated', item})
    if (existing.isAvailable !== item.isAvailable) req.app.get('events').menuSoldout(item)
    res.json({item})
  }
  catch (error) {
    next(error)
  }
})

router.patch('/:id/availability', requireRole('kitchen', 'manager'), async (req, res, next) => {
  try {
    const existing = await getMenuItemById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Menu item belongs to another restaurant')
    }
    if (typeof req.body?.isAvailable !== 'boolean') {
      throw new BadInputError('isAvailable must be a boolean')
    }
    const item = await updateMenuItem(req.params.id, {isAvailable: req.body.isAvailable})
    req.app.get('events').menuSoldout(item)
    res.json({item})
  }
  catch (error) {
    next(error)
  }
})

router.delete('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getMenuItemById(req.params.id)
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Menu item belongs to another restaurant')
    }
    const result = await deleteMenuItem(req.params.id)
    req.app.get('events').menuUpdated(existing.restaurantId, {entity: 'item', action: 'deleted', id: existing._id})
    res.json(result)
  }
  catch (error) {
    next(error)
  }
})

router.post(
  '/:id/image',
  requireRole('manager'),
  upload.single('image'),
  async (req, res, next) => {
    try {
      const existing = await getMenuItemById(req.params.id)
      if (existing.restaurantId !== req.session.user.restaurantId) {
        throw new ForbiddenError('Menu item belongs to another restaurant')
      }
      if (!req.file?.buffer) {
        throw new BadInputError('Image file is required')
      }
      const imageUrls = await processMenuItemImage(req.file.buffer, existing._id)
      const item = await updateMenuItem(existing._id, {imageUrls})
      req.app.get('events').menuUpdated(item.restaurantId, {entity: 'item', action: 'updated', item})
      res.json({item})
    }
    catch (error) {
      next(error)
    }
  }
)

export default router
