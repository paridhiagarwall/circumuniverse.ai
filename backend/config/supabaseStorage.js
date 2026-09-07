import { createClient } from '@supabase/supabase-js';

// Only needed in production — dev/test keep writing attachments straight to
// local disk (see uploadMiddleware.js), so these creds are unset locally.
const supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  : null;

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'requirement-attachments';

// Production returns absolute Supabase Storage URLs from the upload endpoint;
// dev/test return a relative /api/uploads/requirements/ path (local disk, see
// uploadMiddleware.js). Callers that only ever trust our own upload endpoint's
// output (never an arbitrary client-supplied URL) check against this instead
// of hardcoding one shape.
const LOCAL_UPLOAD_PREFIX = '/api/uploads/requirements/';
const SUPABASE_PUBLIC_PREFIX = process.env.SUPABASE_URL
  ? `${process.env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`
  : null;

export const isOwnUploadUrl = (url) =>
  typeof url === 'string'
  && (url.startsWith(LOCAL_UPLOAD_PREFIX) || (SUPABASE_PUBLIC_PREFIX && url.startsWith(SUPABASE_PUBLIC_PREFIX)));

export const uploadAttachmentBuffer = async (buffer, key, contentType) => {
  if (!supabase) {
    throw new Error('Supabase Storage not configured — set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  }

  const { error } = await supabase.storage.from(BUCKET).upload(key, buffer, { contentType, upsert: false });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(key);
  return data.publicUrl;
};
