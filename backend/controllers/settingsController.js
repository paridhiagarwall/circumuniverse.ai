import { AppSetting } from '../models/index.js';
import { SETTINGS, validateSetting, getAllSettings, getSetting, settingsSchema } from '../utils/settings.js';
import { recordAdminAction } from '../utils/auditLog.js';

// The public slice only: never seller GSTIN/address or retention rules, and
// legal text is reduced to "is it published" so the footer can decide to link.
// @route GET /api/settings/public
export const getPublicSettings = async (req, res) => {
  try {
    const all = await getAllSettings(true, req.tenantId);
    const { legal, ...rest } = all;
    // The raw retention rules stay private; the customer only needs to know
    // whether self-service deletion exists and how long records are kept.
    const { orderRecordYears } = await getSetting('retention', req.tenantId);
    res.json({
      ...rest,
      legal: { terms: !!legal.terms, privacy: !!legal.privacy },
      accountDeletion: { enabled: orderRecordYears !== null, orderRecordYears }
    });
  } catch (error) {
    console.error('Error fetching public settings:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/admin/settings
export const getAdminSettings = async (req, res) => {
  try {
    res.json({ schema: settingsSchema(), values: await getAllSettings(false, req.tenantId) });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/settings/:key
export const updateSetting = async (req, res) => {
  try {
    const { key } = req.params;
    if (!SETTINGS[key]) return res.status(404).json({ message: 'Unknown setting' });
    const { value, error } = validateSetting(key, req.body);
    if (error) return res.status(400).json({ message: error });

    await AppSetting.upsert({ key, tenantId: req.tenantId, value, updatedBy: req.user.id, updatedAt: new Date() });
    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id, action: 'update_setting', targetType: 'Setting', targetId: key,
      // Legal text can be huge; the log only needs to say what changed, not copy it.
      details: { fields: Object.keys(value) }
    });
    res.json({ key, value });
  } catch (error) {
    console.error('Error updating setting:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/settings/legal/:doc   (doc = terms | privacy)
export const getLegalDocument = async (req, res) => {
  try {
    const { doc } = req.params;
    if (!['terms', 'privacy'].includes(doc)) return res.status(404).json({ message: 'Unknown document' });
    const all = await getAllSettings(true, req.tenantId);
    res.json({ text: all.legal[doc] });
  } catch (error) {
    console.error('Error fetching legal document:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
