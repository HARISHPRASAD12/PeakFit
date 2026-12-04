import express from 'express';
import sharp from 'sharp';
import { photoSlots } from './models/index.js';
import { databaseLimit } from './security.js';

const maxPixels = 12_000_000;
const formats = { 'image/jpeg': 'jpeg', 'image/png': 'png' };
const signatures = { jpeg: Buffer.from('ffd8ff', 'hex'), png: Buffer.from('89504e470d0a1a0a', 'hex') };
const unsupported = res => res.status(415).json({ error: { code: 'INVALID_IMAGE', message: 'Choose a single JPEG or PNG image of up to 12 megapixels.' } });

export function photoRouter({ ProgressPhoto, RateBucket }, key) {
  const router = express.Router();
  let processing = 0;
  router.param('slot', (req, res, next, slot) => {
    if (!photoSlots.includes(slot)) return res.status(404).json({ error: { message: 'Unknown photo slot.' } });
    req.photoFilter = { userId: req.account._id, slot };
    next();
  });
  router.get('/', async (req, res) => {
    const photos = await ProgressPhoto.find({ userId: req.account._id }).select('slot updatedAt -_id').lean();
    res.json(photos);
  });
  router.get('/:slot', async (req, res) => {
    const photo = await ProgressPhoto.findOne(req.photoFilter).select('+image');
    if (!photo) return res.status(404).json({ error: { message: 'Photo not found.' } });
    res.type('jpeg').send(photo.image);
  });
  router.delete('/:slot', async (req, res) => {
    await ProgressPhoto.deleteOne(req.photoFilter);
    res.sendStatus(204);
  });
  router.put('/:slot',
    databaseLimit(RateBucket, key, { scope: 'photo', max: 12, periodMs: 600000, perUser: true }),
    (req, res, next) => req.is(Object.keys(formats)) ? next() : unsupported(res),
    express.raw({ type: Object.keys(formats), limit: '4mb', inflate: false }),
    async (req, res) => {
      const format = formats[req.is(Object.keys(formats))];
      if (!Buffer.isBuffer(req.body) || !req.body.subarray(0, signatures[format].length).equals(signatures[format])) return unsupported(res);
      if (processing >= 2) return res.set('Retry-After', '2').status(503).json({ error: { message: 'Image processor is busy. Try again in a moment.' } });
      processing++;
      let bytes;
      try {
        const image = sharp(req.body, { limitInputPixels: maxPixels, failOn: 'warning' });
        const metadata = await image.metadata();
        if (metadata.format !== format || (metadata.pages ?? 1) !== 1 || metadata.width * metadata.height > maxPixels) return unsupported(res);
        // Re-encoding drops EXIF, GPS, filenames and other client metadata.
        bytes = await image.rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 80 }).toBuffer();
        if (bytes.length > 2 * 1024 * 1024) return unsupported(res);
      } catch {
        return unsupported(res);
      } finally {
        processing--;
      }
      await ProgressPhoto.updateOne(req.photoFilter, { $set: { image: bytes } }, { upsert: true, runValidators: true });
      res.sendStatus(204);
    });
  return router;
}
