import {Router} from 'express';
import multer from 'multer';
import {
  createMenuItem,
  deleteMenuItem,
  getMenuItemById,
  updateMenuItem
} from '../data/menu.js';
import {requireRole} from '../middleware/auth.js';
import {processMenuItemImage} from '../utils/imageProcessor.js';
import {BadInputError, ForbiddenError} from '../utils/validation.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024},
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new BadInputError('Only JPEG, PNG, and WebP images are allowed'));
    }
    return cb(null, true);
  }
});

const router = Router();

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const item = await createMenuItem({
      ...(req.body ?? {}),
      restaurantId: req.session.user.restaurantId
    });
    res.status(201).json({item});
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getMenuItemById(req.params.id);
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Menu item belongs to another restaurant');
    }
    const item = await updateMenuItem(req.params.id, req.body ?? {});
    res.json({item});
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    const existing = await getMenuItemById(req.params.id);
    if (existing.restaurantId !== req.session.user.restaurantId) {
      throw new ForbiddenError('Menu item belongs to another restaurant');
    }
    const result = await deleteMenuItem(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:id/image',
  requireRole('manager'),
  upload.single('image'),
  async (req, res, next) => {
    try {
      const existing = await getMenuItemById(req.params.id);
      if (existing.restaurantId !== req.session.user.restaurantId) {
        throw new ForbiddenError('Menu item belongs to another restaurant');
      }
      if (!req.file?.buffer) {
        throw new BadInputError('Image file is required');
      }
      const imageUrls = await processMenuItemImage(req.file.buffer, existing._id);
      const item = await updateMenuItem(existing._id, {imageUrls});
      res.json({item});
    } catch (error) {
      next(error);
    }
  }
);

export default router;
