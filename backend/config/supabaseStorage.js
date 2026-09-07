import { createClient } from '@supabase/supabase-js';

// Only needed in production — dev/test keep writing attachments straight to
// local disk (see uploadMiddleware.js), so these creds are unset locally.
const supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  : null;

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'requirement-attachments';

export const uploadAttachmentBuffer = async (buffer, key, contentType) => {
  if (!supabase) {
    throw new Error('Supabase Storage not configured — set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  }

  const { error } = await supabase.storage.from(BUCKET).upload(key, buffer, { contentType, upsert: false });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(key);
  return data.publicUrl;
};
