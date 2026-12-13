import fs from 'fs/promises';
import path from 'path';
import im from 'imagemagick';
import {config} from '../config/settings.js';

const convertAsync = (args) =>
  new Promise((resolve, reject) => {
    im.convert(args, (err, stdout) => {
      if (err) return reject(err);
      return resolve(stdout);
    });
  });

/**
 * Process an uploaded menu item image into two cropped, compressed WebP variants
 * (400x300 thumbnail for menu lists and 800x600 detail view).
 */
export const processMenuItemImage = async (buffer, itemId) => {
  const uploadRoot = path.join(config.serverRoot, config.uploadDir);
  await fs.mkdir(uploadRoot, {recursive: true});

  const tempInput = path.join(uploadRoot, `${itemId}-raw-${Date.now()}`);
  const thumbFile = `${itemId}-thumb.webp`;
  const detailFile = `${itemId}-detail.webp`;
  const thumbPath = path.join(uploadRoot, thumbFile);
  const detailPath = path.join(uploadRoot, detailFile);

  await fs.writeFile(tempInput, buffer);
  try {
    await Promise.all([
      convertAsync([
        tempInput,
        '-auto-orient',
        '-resize',
        '400x300^',
        '-gravity',
        'center',
        '-extent',
        '400x300',
        '-quality',
        '80',
        thumbPath
      ]),
      convertAsync([
        tempInput,
        '-auto-orient',
        '-resize',
        '800x600^',
        '-gravity',
        'center',
        '-extent',
        '800x600',
        '-quality',
        '85',
        detailPath
      ])
    ]);
  } finally {
    await fs.unlink(tempInput).catch(() => {});
  }

  return {
    thumb: `/uploads/${thumbFile}`,
    detail: `/uploads/${detailFile}`
  };
};
