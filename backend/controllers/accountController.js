import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Op } from 'sequelize';
import {
  User, Order, CartItem, WishlistItem, SavedAddress, Review, CircumlyFeedback, Session, OrderMessage, DeletedAccount, sequelize
} from '../models/index.js';
import { getSetting } from '../utils/settings.js';
import { can, isStaffRole } from '../utils/permissions.js';

// @desc    Delete the caller's own account (issue #96). Personal data is erased
//          or anonymised; orders and invoices are kept (tax records) with the
//          user row anonymised, and a purge date is recorded. Disabled until the
//          owner sets a retention period in Business Settings.
// @route   POST /api/account/delete   body: { password }
export const deleteMyAccount = async (req, res) => {
  try {
    const { orderRecordYears } = await getSetting('retention', req.tenantId);
    if (orderRecordYears === null || orderRecordYears === undefined) {
      return res.status(403).json({ message: 'Account deletion is not available online. Please contact support.' });
    }
    if (isStaffRole(req.membership.role)) {
      return res.status(403).json({ message: 'Admin accounts cannot be deleted here.' });
    }

    const { password } = req.body;
    const user = await User.findByPk(req.user.id);
    if (!password || !(await bcrypt.compare(password, user.password))) {
      // Deliberately not 401: the frontend's fetch wrapper treats any 401 as an
      // expired session and signs the user out, which would swallow this message.
      return res.status(403).json({ message: 'Password is incorrect' });
    }

    const activeOrders = await Order.count({
      where: { userId: user.id, status: { [Op.notIn]: ['Delivered', 'Cancelled'] } }
    });
    if (activeOrders > 0) {
      return res.status(400).json({ message: `You have ${activeOrders} order(s) still in progress. Please wait until they are delivered or cancelled.` });
    }
    const refundsPending = await Order.count({
      where: { userId: user.id, status: 'Cancelled', advance: { [Op.gt]: 0 }, paymentStatus: { [Op.ne]: 'Refunded' } }
    });
    if (refundsPending > 0) {
      return res.status(400).json({ message: `You have ${refundsPending} cancelled order(s) with a payment still to be refunded. Please wait for the refund first.` });
    }

    const purgeAfter = new Date();
    purgeAfter.setFullYear(purgeAfter.getFullYear() + orderRecordYears);

    await sequelize.transaction(async (transaction) => {
      const where = { where: { userId: user.id }, transaction };
      await CartItem.destroy(where);
      await WishlistItem.destroy(where);
      await SavedAddress.destroy(where);
      await Review.destroy(where);
      await CircumlyFeedback.destroy(where);
      await Session.destroy(where);
      await OrderMessage.destroy({ where: { senderId: user.id }, transaction });

      await user.update({
        name: 'Deleted user',
        email: `deleted-${user.id}@deleted.invalid`,
        phone: `deleted-${user.id}`,
        password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
        companyName: null,
        gstNumber: null,
        businessType: null,
        address: null,
        notificationPrefs: null,
        isVerified: false,
        otpHash: null,
        otpExpiresAt: null,
        otpPurpose: null,
        // Invalidates every JWT issued before now (see protect()).
        tokenVersion: (user.tokenVersion || 0) + 1
      }, { transaction });

      await DeletedAccount.create({ userId: user.id, purgeAfter }, { transaction });
    });

    res.json({ message: 'Your account has been deleted.' });
  } catch (error) {
    console.error('Error deleting account:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
