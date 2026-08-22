import { isValidPhoneNumber, parsePhoneNumberFromString, getCountryCallingCode } from 'libphonenumber-js';

// Same normalization src/lib/phoneValidation.js does client-side, applied again here
// so what's actually persisted is always the clean national-significant-number even
// if the client sent "+919876543210" (or the frontend validation was bypassed) —
// never a redundant-prefixed string like "919876543210".
export const normalizeNationalNumber = (rawInput, countryIso) => {
  if (!rawInput) return '';
  const parsed = parsePhoneNumberFromString(rawInput, countryIso);
  if (parsed) return parsed.nationalNumber;
  return rawInput.replace(/\D/g, '');
};

// Country-aware mobile number validation (backend). Mirrors src/lib/phoneValidation.js
// on the frontend — both wrap the same libphonenumber-js metadata so a number that
// passes client-side is guaranteed to pass here too, and a number that reaches this
// API directly (frontend bypassed) is validated independently rather than trusted.
//
// `nationalNumber` is the digits-only number as dialled domestically (no leading "+"
// or country code) — this matches how User.phone / shippingAddress.mobile have always
// been stored, so no existing data format changes.
export const isValidMobileForCountry = (nationalNumber, countryIso) => {
  if (!nationalNumber || !countryIso) return false;
  try {
    return isValidPhoneNumber(nationalNumber, countryIso);
  } catch {
    return false;
  }
};

export const mobileValidationMessage = (countryIso) => {
  try {
    const code = getCountryCallingCode(countryIso);
    return `Please enter a valid mobile number for the selected country (+${code}).`;
  } catch {
    return 'Please enter a valid mobile number for the selected country.';
  }
};
