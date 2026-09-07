import path from 'node:path';
import crypto from 'node:crypto';
import { uploadAttachmentBuffer } from '../config/supabaseStorage.js';

// @desc    Upload a custom-requirement attachment (photo or PDF)
// @route   POST /api/uploads/requirement
// @access  Private
export const uploadRequirementFile = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }

  if (process.env.NODE_ENV === 'production') {
    const ext = path.extname(req.file.originalname).toLowerCase();
    const key = `${crypto.randomUUID()}${ext}`;
    const url = await uploadAttachmentBuffer(req.file.buffer, key, req.file.mimetype);
    return res.status(201).json({ url, originalName: req.file.originalname, size: req.file.size });
  }

  res.status(201).json({
    url: `/api/uploads/requirements/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
  });
};
