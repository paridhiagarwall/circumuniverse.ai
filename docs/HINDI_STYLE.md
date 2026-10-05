# Hindi style rules

Hindi in this app is for shopkeepers and small businesses, so it uses the words they actually say.

1. **Simple everyday Hindi.** Where people say the English word, write the English word in Devanagari: ऑर्डर, कार्ट, पेमेंट, इनवॉइस, कस्टमर, प्रोडक्ट, अकाउंट, कैंसल, डिलीवरी, डिस्पैच, स्टेटस, क्वांटिटी, कन्फर्म. Avoid formal words such as भुगतान, ग्राहक, खाता, रद्द, स्थिति, पुष्टि, अनिवार्य.
2. **Names are written, not translated.** Product, brand and category names are written in Hindi letters exactly as they sound in English: "Brake Pad" is ब्रेक पैड, "Engine Oil" is इंजन ऑयल, "Oil Filter" is ऑयल फ़िल्टर (not तेल फ़िल्टर). A translated name can change what the part is. Model codes and sizes (20W-40, DOT4, 5L) stay in Latin letters.
3. **Enforced, not just advised.**
   - The server refuses a product's Hindi name that has no Hindi letters (`backend/utils/devanagari.js`, covered by `productHindiName` tests).
   - `i18nLocale` fails the build if a translation uses one of the retired formal words, so the UI Hindi stays simple.
4. **Gender and grammar:** पेमेंट, स्टेटस, समरी, अकाउंट, कार्ट are masculine in this app ("ऑर्डर का स्टेटस", "पेमेंट हो गया"); ऑर्डर is masculine ("ऑर्डर कन्फर्म हुआ").
5. **A missing translation shows English**, never a raw key.

To add or change a string: edit `src/locales/hi.js`, keep the English text as the key, run `npm test` in `backend/` (the locale tests run there).
