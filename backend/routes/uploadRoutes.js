import express from 'express';
import multer from 'multer';
import { protect, requirePermission } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import { uploadRequirementAttachment, MAX_ATTACHMENT_BYTES } from '../middleware/uploadMiddleware.js';
import { uploadRequirementFile, uploadProductImage } from '../controllers/uploadController.js';
import { getSignedAttachmentUrl } from '../controllers/attachmentController.js';

const router = express.Router();

// 20/15min — the most resource-intensive of these (disk/bandwidth per
// request), so the tightest limit of the four.
const uploadLimiter = createLimiter(20);

// Translates multer's raw errors into the same clear, user-facing text the
// AddRequirement form itself checks for before ever hitting the network.
const handleUpload = (req, res, next) => {
  uploadRequirementAttachment(req, res, (err) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: `File is too large. Max size is ${MAX_ATTACHMENT_BYTES / (1024 * 1024)} MB.` });
    }
    if (err && err.message === 'UNSUPPORTED_FILE_TYPE') {
      return res.status(400).json({ message: 'Unsupported file type. Allowed: JPG, JPEG, PNG, HEIC/HEIF, MPO, PDF.' });
    }
    if (err) {
      return res.status(400).json({ message: 'Upload failed. Please try again.' });
    }
    next();
  });
};

router.get('/signed-url', protect, createLimiter(120), getSignedAttachmentUrl);
router.post('/requirement', protect, uploadLimiter, handleUpload, uploadRequirementFile);
router.post('/product-image', protect, requirePermission('product.write'), uploadLimiter, handleUpload, uploadProductImage);

export default router;
