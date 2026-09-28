import { Country, State } from 'country-state-city';

// Single source of truth for what Circumly onboarding collects and how each
// value is validated. The LLM only ever proposes values — nothing it says is
// saved until it passes sanitizeUpdates() here, which enforces the same rules
// as Account Settings (same GSTIN pattern, PIN length rules).

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const BUSINESS_TYPES = [
  'Garage / Workshop',
  'Dealer / Retailer',
  'Fleet / Transport',
  'Manufacturer',
  'Distributor / Wholesaler',
  'Other',
];

const ADDRESS_KEYS = ['addressLine', 'village', 'district', 'country', 'stateCode', 'city', 'pincode'];

const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

const resolveCountry = (value) => {
  const v = clean(value, 60);
  if (!v) return null;
  const all = Country.getAllCountries();
  const hit = all.find((c) => c.isoCode.toLowerCase() === v.toLowerCase())
    || all.find((c) => c.name.toLowerCase() === v.toLowerCase());
  return hit ? hit.isoCode : null;
};

// The model gives a state as a name ("Maharashtra") or an ISO code ("MH");
// Account Settings stores the ISO code, so resolve to that.
const resolveState = (value, countryIso) => {
  const v = clean(value, 60);
  if (!v) return null;
  const states = State.getStatesOfCountry(countryIso);
  const hit = states.find((s) => s.isoCode.toLowerCase() === v.toLowerCase())
    || states.find((s) => s.name.toLowerCase() === v.toLowerCase());
  return hit ? hit.isoCode : null;
};

const matchBusinessType = (value) => {
  const v = clean(value, 60);
  if (!v) return '';
  const hit = BUSINESS_TYPES.find((t) => t.toLowerCase() === v.toLowerCase());
  return hit || v.slice(0, 60);
};

// Effective country: what the profile already has, else the country the phone
// number was validated against — so Circumly never asks India-registered users
// which country they are in.
export const effectiveCountry = (user) => user.address?.country || user.phoneCountry || 'IN';

// Ordered: this is the order Circumly asks in. `optional` fields count as
// answered once they are non-null (an empty string means "user said none").
export const getMissingFields = (user) => {
  const a = user.address || {};
  const missing = [];
  if (!clean(user.name, 100)) missing.push('name');
  if (!clean(user.companyName, 120)) missing.push('companyName');
  if (!clean(user.businessType, 60)) missing.push('businessType');
  if (user.gstNumber === null || user.gstNumber === undefined) missing.push('gstNumber');
  if (!clean(a.addressLine, 200)) missing.push('addressLine');
  if (!clean(a.stateCode, 10)) missing.push('state');
  if (!clean(a.city, 80)) missing.push('city');
  if (!clean(a.pincode, 12)) missing.push('pincode');
  if (!user.notificationPrefs) missing.push('notificationPrefs');
  return missing;
};

// Validates raw model output. Returns the columns to write (`changes`), the
// fields it accepted (`saved`, for the UI chips) and the ones it refused with a
// user-readable reason (`rejected`). Unknown keys are dropped silently — the
// model can never touch role, email, password, etc.
export const sanitizeUpdates = (raw, user) => {
  const changes = {};
  const addressChanges = {};
  const saved = [];
  const rejected = [];
  if (!raw || typeof raw !== 'object') return { changes, saved, rejected };

  const has = (k) => raw[k] !== undefined && raw[k] !== null && raw[k] !== '';

  if (has('name')) {
    const name = clean(raw.name, 100);
    if (name.length < 2) rejected.push({ field: 'name', message: 'Name is too short.' });
    else { changes.name = name; saved.push('name'); }
  }
  if (has('companyName')) {
    const v = clean(raw.companyName, 120);
    if (v.length < 2) rejected.push({ field: 'companyName', message: 'Company name is too short.' });
    else { changes.companyName = v; saved.push('companyName'); }
  }
  if (has('businessType')) {
    changes.businessType = matchBusinessType(raw.businessType);
    saved.push('businessType');
  }

  // gstNumber: only an explicit "NONE" means "no GSTIN" — an empty value is
  // what a model emits for "not mentioned", and must not mark GST as answered.
  // Anything else must be a real GSTIN.
  if (has('gstNumber')) {
    const g = clean(String(raw.gstNumber), 30).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (g === 'NONE' || g === 'NA' || g === 'NIL') {
      changes.gstNumber = '';
      saved.push('gstNumber');
    } else if (!GSTIN_REGEX.test(g)) {
      rejected.push({ field: 'gstNumber', message: 'That GSTIN is not valid. It has 15 characters, e.g. 27AAPFU0939F1ZV.' });
    } else {
      changes.gstNumber = g;
      saved.push('gstNumber');
    }
  }

  const existing = user.address || {};
  let country = effectiveCountry(user);
  if (has('country')) {
    const iso = resolveCountry(raw.country);
    if (!iso) rejected.push({ field: 'country', message: 'I could not recognise that country.' });
    else { country = iso; addressChanges.country = iso; saved.push('country'); }
  }

  if (has('addressLine')) {
    const v = clean(raw.addressLine, 200);
    if (v.length < 5) rejected.push({ field: 'addressLine', message: 'Please give a complete street address.' });
    else { addressChanges.addressLine = v; saved.push('addressLine'); }
  }
  if (has('village')) { addressChanges.village = clean(raw.village, 80); saved.push('village'); }
  if (has('district')) { addressChanges.district = clean(raw.district, 80); saved.push('district'); }

  const stateInput = has('state') ? raw.state : has('stateCode') ? raw.stateCode : null;
  if (stateInput) {
    const code = resolveState(stateInput, country);
    if (!code) rejected.push({ field: 'state', message: 'I could not match that state.' });
    else { addressChanges.stateCode = code; saved.push('state'); }
  }
  if (has('city')) {
    const v = clean(raw.city, 80);
    if (v.length < 2) rejected.push({ field: 'city', message: 'City is too short.' });
    else { addressChanges.city = v; saved.push('city'); }
  }
  if (has('pincode')) {
    const d = String(raw.pincode).replace(/\D/g, '');
    if (country === 'IN' ? d.length !== 6 : d.length < 4 || d.length > 10) {
      rejected.push({
        field: 'pincode',
        message: country === 'IN' ? 'An Indian PIN code has exactly 6 digits.' : 'The postal code must be at least 4 digits.',
      });
    } else {
      addressChanges.pincode = d;
      saved.push('pincode');
    }
  }

  if (raw.notificationPrefs && typeof raw.notificationPrefs === 'object') {
    const p = raw.notificationPrefs;
    const prefs = {};
    for (const key of ['orderUpdates', 'paymentAlerts', 'smsAlerts']) {
      if (typeof p[key] === 'boolean') prefs[key] = p[key];
    }
    if (Object.keys(prefs).length) {
      changes.notificationPrefs = {
        orderUpdates: user.notificationPrefs?.orderUpdates ?? true,
        paymentAlerts: user.notificationPrefs?.paymentAlerts ?? true,
        smsAlerts: user.notificationPrefs?.smsAlerts ?? true,
        ...prefs,
      };
      saved.push('notificationPrefs');
    }
  }

  if (Object.keys(addressChanges).length) {
    const merged = { ...existing, ...addressChanges };
    // Changing country/state invalidates a previously saved state/city pair.
    if (addressChanges.country && addressChanges.country !== existing.country && !addressChanges.stateCode) {
      delete merged.stateCode;
    }
    changes.address = Object.fromEntries(ADDRESS_KEYS.filter((k) => merged[k] !== undefined).map((k) => [k, merged[k]]));
  }

  return { changes, saved, rejected };
};
