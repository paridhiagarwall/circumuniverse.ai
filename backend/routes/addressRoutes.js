import express from 'express';
import { getAddresses, createAddress, deleteAddress } from '../controllers/addressController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();
const addressMutateLimiter = createLimiter(60);

router.route('/')
  .get(protect, getAddresses)
  .post(protect, addressMutateLimiter, createAddress);
router.delete('/:id', protect, addressMutateLimiter, deleteAddress);

export default router;
