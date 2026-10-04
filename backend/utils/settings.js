import { AppSetting } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';

// Business rules the owner decides (seller details, cancellation window,
// freight, loyalty, lead time, legal text). Every one ships with a default
// that changes nothing, so nothing here alters behavior until an admin sets
// it. Each field is validated server-side; `public` marks the part safe to
// show to anyone.
const str = (max) => (v) => (v === undefined || v === null ? '' : typeof v === 'string' && v.trim().length <= max ? v.trim() : undefined);
const optNum = (min, max) => (v) => {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const bool = (v) => (typeof v === 'boolean' ? v : undefined);

export const SETTINGS = {
  seller: {
    label: 'Seller details (printed on invoices)',
    public: false,
    fields: {
      legalName: { label: 'Legal name', type: 'text', parse: str(150), default: '' },
      gstin: { label: 'GSTIN', type: 'text', parse: (v) => { const s = str(15)(v); return s === undefined || s === '' || /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/.test(s.toUpperCase()) ? (s ? s.toUpperCase() : s) : undefined; }, default: '' },
      address: { label: 'Registered address', type: 'textarea', parse: str(400), default: '' },
      invoicePrefix: { label: 'Invoice number prefix (1-3 letters/digits, e.g. SNE; GST caps the full number at 16 characters)', type: 'text', parse: (v) => { const s = str(3)(v); return s === undefined || s === '' || /^[A-Za-z0-9]{1,3}$/.test(s) ? (s ? s.toUpperCase() : s) : undefined; }, default: '' },
      stateCode: { label: 'State code (2 digits, e.g. 09)', type: 'text', parse: (v) => { const s = str(2)(v); return s === undefined || s === '' || /^[0-9]{2}$/.test(s) ? s : undefined; }, default: '' },
    },
  },
  cancellation: {
    label: 'Customer cancellation',
    public: true,
    fields: {
      windowHours: { label: 'Hours after placing during which a customer may cancel (blank = customers cannot cancel)', type: 'number', parse: optNum(0, 24 * 365), default: null },
    },
  },
  freight: {
    label: 'Freight / shipping charge',
    public: true,
    fields: {
      enabled: { label: 'Charge freight', type: 'bool', parse: bool, default: false },
      flatAmount: { label: 'Flat freight amount (Rs.)', type: 'number', parse: (v) => { const n = optNum(0, 1000000)(v); return n === null ? 0 : n; }, default: 0 },
      freeAboveSubtotal: { label: 'Free freight when subtotal is at least (Rs., blank = never free)', type: 'number', parse: optNum(0, 100000000), default: null },
    },
  },
  loyalty: {
    label: 'Repeat-customer discount',
    public: true,
    fields: {
      enabled: { label: 'Enable', type: 'bool', parse: bool, default: false },
      afterDeliveredOrders: { label: 'Applies once a customer has this many delivered orders', type: 'number', parse: (v) => { const n = optNum(1, 1000)(v); return n === null ? undefined : n; }, default: 3 },
      discountPercent: { label: 'Discount on the order subtotal (%)', type: 'number', parse: (v) => { const n = optNum(0, 50)(v); return n === null ? undefined : n; }, default: 5 },
    },
  },
  leadTime: {
    label: 'Dispatch lead time shown before purchase',
    public: true,
    fields: {
      text: { label: 'Message shown to customers (blank = nothing shown)', type: 'text', parse: str(200), default: '' },
    },
  },
  legal: {
    label: 'Terms of Service and Privacy Policy',
    public: true,
    fields: {
      terms: { label: 'Terms of Service text (blank = page hidden)', type: 'textarea', parse: str(50000), default: '' },
      privacy: { label: 'Privacy Policy text (blank = page hidden)', type: 'textarea', parse: str(50000), default: '' },
    },
  },
  retention: {
    label: 'Account deletion',
    public: false,
    fields: {
      orderRecordYears: { label: 'Years to keep order and invoice records after an account is deleted (blank = account deletion is disabled)', type: 'number', parse: optNum(0, 50), default: null },
    },
  },
};

export const defaultsFor = (key) => Object.fromEntries(Object.entries(SETTINGS[key].fields).map(([f, def]) => [f, def.default]));

// Returns a fully validated object, or { error } naming the bad field.
export const validateSetting = (key, input) => {
  const def = SETTINGS[key];
  if (!def || typeof input !== 'object' || input === null) return { error: 'Invalid setting' };
  const out = {};
  for (const [name, field] of Object.entries(def.fields)) {
    const parsed = field.parse(input[name] === undefined ? field.default : input[name]);
    if (parsed === undefined) return { error: `Invalid value for ${field.label}` };
    out[name] = parsed;
  }
  return { value: out };
};

// tenantId defaults to Tenant 1 only while callers are being converted to pass
// req.tenantId; the default is removed when the last caller is converted.
export const getSetting = async (key, tenantId = DEFAULT_TENANT_ID) => {
  const row = await AppSetting.findOne({ where: { key, tenantId } });
  // Merge over defaults so a field added later still has a value.
  return { ...defaultsFor(key), ...(row?.value || {}) };
};

export const getAllSettings = async (onlyPublic = false, tenantId = DEFAULT_TENANT_ID) => {
  const rows = await AppSetting.findAll({ where: { tenantId } });
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(
    Object.keys(SETTINGS)
      .filter((k) => !onlyPublic || SETTINGS[k].public)
      .map((k) => [k, { ...defaultsFor(k), ...(stored[k] || {}) }])
  );
};

export const settingsSchema = () => Object.fromEntries(
  Object.entries(SETTINGS).map(([k, d]) => [k, {
    label: d.label,
    fields: Object.fromEntries(Object.entries(d.fields).map(([n, f]) => [n, { label: f.label, type: f.type }])),
  }])
);
