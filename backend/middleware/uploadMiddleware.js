import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';

// Custom-requirement attachments only. Mirrors the client-side accept list in
// AddRequirement.jsx — kept here too because a request hitting this endpoint
// directly must not be able to bypass either check.
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif', '.mpo', '.pdf']);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/heif',
  'image/heif-sequence',
  'image/heic-sequence',
  'image/mpo',
  'application/pdf',
  // Some mobile browsers can't identify HEIC/HEIF/MPO and fall back to this —
  // the extension check above is what actually gates those files.
  'application/octet-stream',
]);
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

// Render's free tier has no persistent disk — it's wiped on every redeploy
// and on restart after idle spin-down. Production buffers the file in memory
// and hands it off to Supabase Storage (uploadController.js); dev/test keep
// writing straight to local disk — faster, no network dependency for tests.
const storage = process.env.NODE_ENV === 'production'
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: path.join(process.cwd(), 'uploads', 'requirements'),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    });

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(new Error('UNSUPPORTED_FILE_TYPE'));
    return;
  }
  cb(null, true);
};

export const uploadRequirementAttachment = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 },
}).single('file');
