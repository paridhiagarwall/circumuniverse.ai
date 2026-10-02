import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { uploadAttachmentBuffer } from '../config/supabaseStorage.js';
import { matchesFileSignature, readFileHead } from '../utils/fileSignature.js';

// Product photos are rendered by every customer's browser, so only formats
// browsers display natively (the requirement flow also takes HEIC/MPO/PDF).
const PRODUCT_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);

const handleUpload = async (req, res, { allowedExtensions } = {}) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }
  const ext = path.extname(req.file.originalname).toLowerCase();

  if (allowedExtensions && !allowedExtensions.has(ext)) {
    if (req.file.path) await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ message: 'Unsupported file type. Allowed: JPG, JPEG, PNG.' });
  }

  if (process.env.NODE_ENV === 'production') {
    // uploadMiddleware.js's fileFilter only checked the client-declared
    // extension/Content-Type, both trivial to fake (issue #140) — confirm the
    // actual bytes before this ever reaches Supabase Storage.
    if (!matchesFileSignature(req.file.buffer, ext)) {
      return res.status(400).json({ message: 'File content does not match its extension.' });
    }
    const key = `${crypto.randomUUID()}${ext}`;
    const url = await uploadAttachmentBuffer(req.file.buffer, key, req.file.mimetype);
    return res.status(201).json({ url, originalName: req.file.originalname, size: req.file.size });
  }

  // Dev/test already wrote the file to local disk (multer's diskStorage runs
  // before this handler) — read just its first bytes back to check, and
  // remove it immediately if the content doesn't match.
  const head = await readFileHead(req.file.path);
  if (!matchesFileSignature(head, ext)) {
    await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ message: 'File content does not match its extension.' });
  }

  res.status(201).json({
    url: `/api/uploads/requirements/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
  });
};

// @desc    Upload a custom-requirement attachment (photo or PDF)
// @route   POST /api/uploads/requirement
// @access  Private
export const uploadRequirementFile = (req, res) => handleUpload(req, res);

// @desc    Upload a product photo (issue #75: Product.image was a raw URL
//          text field with no upload flow)
// @route   POST /api/uploads/product-image
// @access  Private/Admin
export const uploadProductImage = (req, res) => handleUpload(req, res, { allowedExtensions: PRODUCT_IMAGE_EXTENSIONS });
