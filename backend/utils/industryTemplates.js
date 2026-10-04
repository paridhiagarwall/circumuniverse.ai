// Starting catalogues a new workspace can begin from. A template is data, not
// code paths: the platform treats an automotive workspace exactly like any
// other, and the owner can rename, delete or add categories afterwards.
// Hindi names are the English names written in Hindi letters (the platform's
// rule for names), not translations.
export const INDUSTRY_TEMPLATES = {
  automotive: {
    name: 'Automotive parts and lubricants',
    // Product fields this industry usually needs. They become the workspace's own
    // editable attribute definitions; nothing here is hardcoded into Product.
    attributes: [
      { key: 'vehicle_make', labelEn: 'Vehicle make', labelHi: 'वाहन निर्माता', type: 'text' },
      { key: 'vehicle_model', labelEn: 'Vehicle model', labelHi: 'वाहन मॉडल', type: 'text' },
      { key: 'vehicle_variant', labelEn: 'Vehicle variant', labelHi: 'वाहन वैरिएंट', type: 'text' },
      { key: 'year_range', labelEn: 'Year range', labelHi: 'वर्ष सीमा', type: 'text' },
      { key: 'engine', labelEn: 'Engine', labelHi: 'इंजन', type: 'text' },
      { key: 'part_number', labelEn: 'Part number', labelHi: 'पार्ट नंबर', type: 'text' },
      { key: 'viscosity', labelEn: 'Oil viscosity', labelHi: 'ऑयल विस्कोसिटी', type: 'select',
        options: ['0W-20', '5W-30', '5W-40', '10W-30', '15W-40', '20W-40', '20W-50', '75W-90', '80W-90', '85W-140'] },
      { key: 'pack_size', labelEn: 'Pack size', labelHi: 'पैक साइज़', type: 'text' },
    ],
    categories: [
      { nameEn: 'Auto Parts', nameHi: 'ऑटो पार्ट्स', icon: '🔧', subcategories: [
        { nameEn: 'Engine Parts', nameHi: 'इंजन पार्ट्स' },
        { nameEn: 'Filters', nameHi: 'फ़िल्टर' },
        { nameEn: 'Brake Parts', nameHi: 'ब्रेक पार्ट्स' },
        { nameEn: 'Suspension and Steering', nameHi: 'सस्पेंशन और स्टीयरिंग' },
        { nameEn: 'Electricals and Lighting', nameHi: 'इलेक्ट्रिकल्स और लाइटिंग' },
      ] },
      { nameEn: 'Automotive Lubricants', nameHi: 'ऑटोमोटिव लुब्रिकेंट', icon: '🛢️', subcategories: [
        { nameEn: 'Engine Oil', nameHi: 'इंजन ऑयल' },
        { nameEn: 'Gear Oil', nameHi: 'गियर ऑयल' },
        { nameEn: 'Grease', nameHi: 'ग्रीस' },
        { nameEn: 'Coolant and Fluids', nameHi: 'कूलेंट और फ्लुइड्स' },
      ] },
    ],
  },
  general: {
    name: 'General products (start empty)',
    attributes: [],
    categories: [],
  },
};

export const templateKeys = () => Object.keys(INDUSTRY_TEMPLATES);
