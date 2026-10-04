import { SavedAddress } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { isValidMobileForCountry, mobileValidationMessage, normalizeNationalNumber } from '../utils/phoneValidation.js';

const MAX_ADDRESSES = 10;
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// @route GET /api/addresses
export const getAddresses = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const addresses = await db.SavedAddress.findAll({ where: { userId: req.user.id }, order: [['createdAt', 'DESC']] });
    res.json(addresses);
  } catch (error) {
    console.error('Error fetching addresses:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/addresses
export const createAddress = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const country = clean(req.body.country, 2).toUpperCase();
    const fields = {
      label: clean(req.body.label, 40) || null,
      name: clean(req.body.name, 100),
      country,
      stateCode: clean(req.body.stateCode, 10) || null,
      city: clean(req.body.city, 80),
      pincode: clean(req.body.pincode, 10),
      address: clean(req.body.address, 300)
    };
    if (!fields.name || !fields.country || !fields.city || !fields.pincode || fields.address.length < 5) {
      return res.status(400).json({ message: 'name, country, city, pincode and a full address are required' });
    }
    const mobile = normalizeNationalNumber(clean(req.body.mobile, 20), country);
    if (!isValidMobileForCountry(mobile, country)) {
      return res.status(400).json({ message: mobileValidationMessage(country) });
    }

    const existing = await db.SavedAddress.count({ where: { userId: req.user.id } });
    if (existing >= MAX_ADDRESSES) {
      return res.status(400).json({ message: `You can save up to ${MAX_ADDRESSES} addresses. Remove one first.` });
    }

    const saved = await db.SavedAddress.create({ ...fields, mobile, userId: req.user.id });
    res.status(201).json(saved);
  } catch (error) {
    console.error('Error saving address:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/addresses/:id
export const deleteAddress = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const removed = await db.SavedAddress.destroy({ where: { id: req.params.id, userId: req.user.id } });
    if (!removed) return res.status(404).json({ message: 'Address not found' });
    res.json({ message: 'Removed' });
  } catch (error) {
    console.error('Error deleting address:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
