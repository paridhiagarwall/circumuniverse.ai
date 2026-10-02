import fs from 'node:fs/promises';

// uploadMiddleware.js's fileFilter only checks what the uploader *claims*
// the file is (its extension and declared Content-Type) — both are trivial
// to set to anything (issue #140). These check the file's actual bytes
// against each extension this app accepts.
const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1'];

const isJpeg = (buf) => buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
const isPng = (buf) => buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
const isPdf = (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-';
// HEIC/HEIF are ISO-BMFF containers: a 4-byte box size, then "ftyp", then a
// 4-byte brand. Checking the brand against the known HEIC/HEIF set (rather
// than just "a ftyp box exists") is a real check, not a full ISO-BMFF parse —
// stated as a real, bounded check rather than an exhaustive one.
const isHeicLike = (buf) => buf.length >= 12 && buf.subarray(4, 8).toString('latin1') === 'ftyp' && HEIC_BRANDS.includes(buf.subarray(8, 12).toString('latin1').toLowerCase());

// MPO (Multi Picture Object, used by some 3D/dual-lens cameras) is a JPEG
// with extra APP2 markers appended after a normal JPEG header, so it shares
// the JPEG signature.
const CHECKS_BY_EXT = {
  '.jpg': [isJpeg], '.jpeg': [isJpeg], '.mpo': [isJpeg],
  '.png': [isPng],
  '.pdf': [isPdf],
  '.heic': [isHeicLike], '.heif': [isHeicLike],
};

// True if `buf`'s actual content matches what `ext` (lowercase, with the
// leading dot, e.g. ".png") claims to be. An extension this app doesn't
// recognise at all never matches — callers should already have rejected
// it via uploadMiddleware.js's ALLOWED_EXTENSIONS before this runs.
export const matchesFileSignature = (buf, ext) => {
  const checks = CHECKS_BY_EXT[ext.toLowerCase()];
  return Boolean(checks) && checks.some((check) => check(buf));
};

// Reads just enough of a file on disk to run the signature check above,
// without loading the whole file into memory — used for dev's disk-storage
// upload path. Production's memoryStorage already has the full buffer from
// multer, so this is never needed there.
export const readFileHead = async (filePath, bytes = 32) => {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};
