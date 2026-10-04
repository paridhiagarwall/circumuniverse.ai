// Product names are shown in Hindi mode as the English name written in Hindi
// letters ("Brake Pad" -> "ब्रेक पैड"), not translated into Hindi words
// ("तेल फ़िल्टर" for "Oil Filter"). Customers look parts up by the name they
// know, and brand and model names are never translated. Digits, units and
// Latin model codes (20W-40, DOT4) may stay as they are, so the rule is only
// that the name contains Devanagari script at all.
const DEVANAGARI = /[\u0900-\u097F]/;

export const hasDevanagari = (value) => typeof value === 'string' && DEVANAGARI.test(value);

export const HINDI_NAME_MESSAGE =
  'The Hindi name must be written in Hindi letters. Write the English name as it sounds, do not translate it (for example "Brake Pad" becomes "ब्रेक पैड").';
