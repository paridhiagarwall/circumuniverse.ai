import { Order } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { isOwnUploadUrl, signedAttachmentUrl } from '../config/supabaseStorage.js';
import { can, isStaffRole } from '../utils/permissions.js';

// @desc    A short-lived link to open one attachment (issue #141). Attachment
//          URLs were public and permanent; the owner of the cart/order line it
//          belongs to, or an admin, now asks for a fresh link instead. Works
//          whether the storage bucket is public or private.
// @route   GET /api/uploads/signed-url?url=<attachmentUrl>
export const getSignedAttachmentUrl = async (req, res) => {
  try {
    const { url } = req.query;
    if (!isOwnUploadUrl(url)) return res.status(400).json({ message: 'Not an attachment URL' });

    const db = tenantDb(req.tenantId);
    const isAdmin = can(req, 'order.read_all');
    const cartLine = await db.CartItem.findOne({ where: isAdmin ? { attachmentUrl: url } : { attachmentUrl: url, userId: req.user.id }, attributes: ['id'] });
    const orderLine = cartLine ? null : await db.OrderItem.findOne({
      where: { attachmentUrl: url },
      attributes: ['id'],
      include: [{ model: Order, as: 'order', attributes: ['userId'], required: true, ...(isAdmin ? {} : { where: { userId: req.user.id } }) }]
    });
    if (!cartLine && !orderLine) {
      // Same answer whether the file exists or belongs to someone else.
      return res.status(404).json({ message: 'Attachment not found' });
    }
    res.json({ url: await signedAttachmentUrl(url) });
  } catch (error) {
    console.error('Error signing attachment URL:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
