import { isValidPhoneNumber, parsePhoneNumberFromString, getCountryCallingCode, getExampleNumber } from 'libphonenumber-js';
import examples from 'libphonenumber-js/examples.mobile.json';

// Country-aware mobile number validation (frontend). Mirrors backend/utils/phoneValidation.js —
// both wrap the same libphonenumber-js metadata, replacing the old single "10-15 digits"
// rule (Auth.jsx) and the hand-maintained partial PHONE_LENGTHS map (Checkout.jsx), neither
// of which actually varied by the country the user selected.

// Turns whatever the user typed/pasted into the plain national-significant-number this
// app has always stored (no leading "+", no country code). Handles a pasted full
// international number ("+919876543210") or one with spaces/hyphens/parens without
// double-prefixing the currently-selected country's code onto it.
export const normalizeNationalNumber = (rawInput, countryIso) => {
  if (!rawInput) return '';
  const parsed = parsePhoneNumberFromString(rawInput, countryIso);
  if (parsed) return parsed.nationalNumber;
  return rawInput.replace(/\D/g, '');
};

export const isValidMobileNumber = (nationalNumber, countryIso) => {
  if (!nationalNumber || !countryIso) return false;
  try {
    return isValidPhoneNumber(nationalNumber, countryIso);
  } catch {
    return false;
  }
};

// Real example number for the selected country (e.g. "9876543210" for IN,
// "2015550123" for US) so the placeholder is never a stale India-only example.
export const mobilePlaceholder = (countryIso) => {
  try {
    const example = getExampleNumber(countryIso, examples);
    return example ? example.nationalNumber : '';
  } catch {
    return '';
  }
};

export const mobileErrorMessage = (countryIso, countryName, lang = 'en') => {
  try {
    const code = getCountryCallingCode(countryIso);
    const place = countryName || (lang === 'en' ? 'the selected country' : 'चयनित देश');
    return lang === 'en'
      ? `Enter a valid mobile number for ${place} (+${code}).`
      : `${place} के लिए मान्य मोबाइल नंबर दर्ज करें (+${code})।`;
  } catch {
    return lang === 'en' ? 'Enter a valid mobile number.' : 'मान्य मोबाइल नंबर दर्ज करें।';
  }
};
