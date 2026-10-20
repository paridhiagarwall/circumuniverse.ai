import sequelize from './config/database.js';
import { Category, Subcategory, Product, ProductSpec } from './models/index.js';

async function seed() {
  try {
    await sequelize.authenticate();
    console.log('Database connected.');

    console.log('Clearing old catalogue data...');
    await Category.destroy({ where: {} });
    await Subcategory.destroy({ where: {} });
    await Product.destroy({ where: {} });
    await ProductSpec.destroy({ where: {} });

    console.log('Seeding explicitly required categories...');

    const catGoods = await Category.create({
      id: 'cat-goods',
      slug: 'general-goods',
      nameEn: 'General Goods',
      nameHi: 'सामान्य सामान',
      icon: '📦'
    });

    const catServices = await Category.create({
      id: 'cat-services',
      slug: 'services',
      nameEn: 'Services',
      nameHi: 'सेवाएं',
      icon: '🛠️'
    });

    const subOffice = await Subcategory.create({
      id: 'sub-office',
      categoryId: catGoods.id,
      slug: 'office-supplies',
      nameEn: 'Office Supplies',
      nameHi: 'ऑफिस सप्लाई'
    });

    const subPackaging = await Subcategory.create({
      id: 'sub-packaging',
      categoryId: catGoods.id,
      slug: 'packaging-materials',
      nameEn: 'Packaging Materials',
      nameHi: 'पैकेजिंग मैटेरियल'
    });

    const subMaintenance = await Subcategory.create({
      id: 'sub-maintenance',
      categoryId: catServices.id,
      slug: 'maintenance-repair',
      nameEn: 'Maintenance & Repair',
      nameHi: 'मेंटेनेंस और रिपेयर'
    });

    const subCleaning = await Subcategory.create({
      id: 'sub-cleaning',
      categoryId: catServices.id,
      slug: 'cleaning-facility',
      nameEn: 'Cleaning & Facility',
      nameHi: 'क्लीनिंग और फैसिलिटी'
    });

    // ── Office Supplies ───────────────────────────────────────────────
    await Product.create({
      id: 'p-goods-1', categoryId: catGoods.id, subcategoryId: subOffice.id,
      slug: 'copier-paper-ream', nameEn: 'Copier Paper (Ream)', nameHi: 'कॉपियर पेपर (रीम)',
      sku: 'SKU-OF-001', detailsEn: 'A4, 75 GSM, 500 sheets per ream.',
      detailsHi: 'A4, 75 GSM, प्रति रीम 500 शीट।',
      price: 280.00, mrp: 320.00, unitEn: 'ream', unitHi: 'रीम', minOrder: 10, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-2', categoryId: catGoods.id, subcategoryId: subOffice.id,
      slug: 'printer-ink-cartridge', nameEn: 'Printer Ink Cartridge', nameHi: 'प्रिंटर इंक कार्ट्रिज',
      sku: 'SKU-OF-002', detailsEn: 'High-yield black ink cartridge, compatible with most inkjet printers.',
      detailsHi: 'हाई-यील्ड ब्लैक इंक कार्ट्रिज, ज़्यादातर इंकजेट प्रिंटर के साथ कंपैटिबल।',
      price: 650.00, mrp: 750.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 5, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-3', categoryId: catGoods.id, subcategoryId: subOffice.id,
      slug: 'stapler-heavy-duty', nameEn: 'Stapler (Heavy Duty)', nameHi: 'स्टेपलर (हैवी ड्यूटी)',
      sku: 'SKU-OF-003', detailsEn: 'Metal body stapler, staples up to 50 sheets.',
      detailsHi: 'मेटल बॉडी स्टेपलर, 50 शीट तक स्टेपल करता है।',
      price: 320.00, mrp: 380.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 5, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-4', categoryId: catGoods.id, subcategoryId: subOffice.id,
      slug: 'whiteboard-markers-pack-12', nameEn: 'Whiteboard Markers (Pack of 12)', nameHi: 'व्हाइटबोर्ड मार्कर (12 का पैक)',
      sku: 'SKU-OF-004', detailsEn: 'Low-odour, quick-dry whiteboard markers, assorted colours.',
      detailsHi: 'लो-ओडर, क्विक-ड्राई व्हाइटबोर्ड मार्कर, अलग-अलग रंगों में।',
      price: 240.00, mrp: 280.00, unitEn: 'pack', unitHi: 'पैक', minOrder: 10, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-5', categoryId: catGoods.id, subcategoryId: subOffice.id,
      slug: 'sticky-notes-pack-20', nameEn: 'Sticky Notes (Pack of 20)', nameHi: 'स्टिकी नोट्स (20 का पैक)',
      sku: 'SKU-OF-005', detailsEn: '75x75mm sticky note pads, assorted colours.',
      detailsHi: '75x75mm स्टिकी नोट पैड, अलग-अलग रंगों में।',
      price: 180.00, mrp: 210.00, unitEn: 'pack', unitHi: 'पैक', minOrder: 10, inStock: true, brand: 'Generic',
    });

    // ── Packaging Materials ───────────────────────────────────────────
    await Product.create({
      id: 'p-goods-6', categoryId: catGoods.id, subcategoryId: subPackaging.id,
      slug: 'corrugated-boxes-pack-50', nameEn: 'Corrugated Boxes (Pack of 50)', nameHi: 'कोरुगेटेड बॉक्स (50 का पैक)',
      sku: 'SKU-PK-001', detailsEn: 'Medium-duty corrugated shipping boxes, 12x9x6 inch.',
      detailsHi: 'मीडियम-ड्यूटी कोरुगेटेड शिपिंग बॉक्स, 12x9x6 इंच।',
      price: 1800.00, mrp: 2000.00, unitEn: 'pack', unitHi: 'पैक', minOrder: 2, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-7', categoryId: catGoods.id, subcategoryId: subPackaging.id,
      slug: 'bubble-wrap-roll-50m', nameEn: 'Bubble Wrap Roll (50m)', nameHi: 'बबल रैप रोल (50 मीटर)',
      sku: 'SKU-PK-002', detailsEn: 'Protective bubble wrap, 50 metre roll.',
      detailsHi: 'प्रोटेक्टिव बबल रैप, 50 मीटर रोल।',
      price: 950.00, mrp: 1100.00, unitEn: 'roll', unitHi: 'रोल', minOrder: 3, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-8', categoryId: catGoods.id, subcategoryId: subPackaging.id,
      slug: 'packing-tape-pack-6', nameEn: 'Packing Tape (Pack of 6)', nameHi: 'पैकिंग टेप (6 का पैक)',
      sku: 'SKU-PK-003', detailsEn: 'Strong-grip packing tape rolls, 48mm width.',
      detailsHi: 'स्ट्रॉंग-ग्रिप पैकिंग टेप रोल, 48mm चौड़ाई।',
      price: 420.00, mrp: 480.00, unitEn: 'pack', unitHi: 'पैक', minOrder: 5, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-9', categoryId: catGoods.id, subcategoryId: subPackaging.id,
      slug: 'stretch-wrap-film', nameEn: 'Stretch Wrap Film', nameHi: 'स्ट्रेच रैप फिल्म',
      sku: 'SKU-PK-004', detailsEn: 'Pallet stretch wrap film, 500mm x 300m.',
      detailsHi: 'पैलेट स्ट्रेच रैप फिल्म, 500mm x 300m।',
      price: 650.00, mrp: 750.00, unitEn: 'roll', unitHi: 'रोल', minOrder: 4, inStock: true, brand: 'Generic',
    });
    await Product.create({
      id: 'p-goods-10', categoryId: catGoods.id, subcategoryId: subPackaging.id,
      slug: 'courier-pouches-pack-100', nameEn: 'Courier Pouches (Pack of 100)', nameHi: 'कूरियर पाउच (100 का पैक)',
      sku: 'SKU-PK-005', detailsEn: 'Tamper-proof courier pouches, medium size.',
      detailsHi: 'टैम्पर-प्रूफ कूरियर पाउच, मीडियम साइज़।',
      price: 850.00, mrp: 950.00, unitEn: 'pack', unitHi: 'पैक', minOrder: 3, inStock: true, brand: 'Generic',
    });

    // ── Maintenance & Repair (services) ───────────────────────────────
    await Product.create({
      id: 'p-svc-1', categoryId: catServices.id, subcategoryId: subMaintenance.id,
      slug: 'ac-repair-visit', nameEn: 'AC Repair Visit', nameHi: 'एसी रिपेयर विजिट',
      sku: 'SKU-SV-001', detailsEn: 'On-site diagnosis and repair for a single AC unit.',
      detailsHi: 'एक AC यूनिट के लिए ऑन-साइट जांच और रिपेयर।',
      price: 500.00, unitEn: 'visit', unitHi: 'विजिट', minOrder: 1, inStock: true, type: 'service',
    });
    await Product.create({
      id: 'p-svc-2', categoryId: catServices.id, subcategoryId: subMaintenance.id,
      slug: 'plumbing-repair-visit', nameEn: 'Plumbing Repair Visit', nameHi: 'प्लंबिंग रिपेयर विजिट',
      sku: 'SKU-SV-002', detailsEn: 'On-site plumbing repair for leaks, fittings and fixtures.',
      detailsHi: 'लीक, फिटिंग और फिक्स्चर के लिए ऑन-साइट प्लंबिंग रिपेयर।',
      price: 400.00, unitEn: 'visit', unitHi: 'विजिट', minOrder: 1, inStock: true, type: 'service',
    });
    await Product.create({
      id: 'p-svc-3', categoryId: catServices.id, subcategoryId: subMaintenance.id,
      slug: 'electrical-repair-visit', nameEn: 'Electrical Repair Visit', nameHi: 'इलेक्ट्रिकल रिपेयर विजिट',
      sku: 'SKU-SV-003', detailsEn: 'On-site electrical fault diagnosis and repair.',
      detailsHi: 'ऑन-साइट इलेक्ट्रिकल फॉल्ट जांच और रिपेयर।',
      price: 450.00, unitEn: 'visit', unitHi: 'विजिट', minOrder: 1, inStock: true, type: 'service',
    });
    await Product.create({
      id: 'p-svc-4', categoryId: catServices.id, subcategoryId: subMaintenance.id,
      slug: 'equipment-maintenance-checkup', nameEn: 'Equipment Maintenance Checkup', nameHi: 'इक्विपमेंट मेंटेनेंस चेकअप',
      sku: 'SKU-SV-004', detailsEn: 'Routine inspection and upkeep for office or industrial equipment.',
      detailsHi: 'ऑफिस या इंडस्ट्रियल इक्विपमेंट के लिए रूटीन इंस्पेक्शन और अपकीप।',
      price: 800.00, unitEn: 'session', unitHi: 'सेशन', minOrder: 1, inStock: true, type: 'service',
    });

    // ── Cleaning & Facility (services) ────────────────────────────────
    await Product.create({
      id: 'p-svc-5', categoryId: catServices.id, subcategoryId: subCleaning.id,
      slug: 'office-deep-cleaning', nameEn: 'Office Deep Cleaning', nameHi: 'ऑफिस डीप क्लीनिंग',
      sku: 'SKU-SV-005', detailsEn: 'Full office deep cleaning, including floors, surfaces and washrooms.',
      detailsHi: 'पूरी ऑफिस डीप क्लीनिंग, फ़्लोर, सतह और वाशरूम सहित।',
      price: 2000.00, unitEn: 'session', unitHi: 'सेशन', minOrder: 1, inStock: true, type: 'service',
    });
    await Product.create({
      id: 'p-svc-6', categoryId: catServices.id, subcategoryId: subCleaning.id,
      slug: 'carpet-cleaning-service', nameEn: 'Carpet Cleaning Service', nameHi: 'कार्पेट क्लीनिंग सर्विस',
      sku: 'SKU-SV-006', detailsEn: 'Deep shampoo cleaning for office or home carpets.',
      detailsHi: 'ऑफिस या घर के कार्पेट के लिए डीप शैम्पू क्लीनिंग।',
      price: 1200.00, unitEn: 'session', unitHi: 'सेशन', minOrder: 1, inStock: true, type: 'service',
    });
    await Product.create({
      id: 'p-svc-7', categoryId: catServices.id, subcategoryId: subCleaning.id,
      slug: 'pest-control-treatment', nameEn: 'Pest Control Treatment', nameHi: 'पेस्ट कंट्रोल ट्रीटमेंट',
      sku: 'SKU-SV-007', detailsEn: 'General pest control treatment for office or warehouse space.',
      detailsHi: 'ऑफिस या वेयरहाउस स्पेस के लिए जनरल पेस्ट कंट्रोल ट्रीटमेंट।',
      price: 1500.00, unitEn: 'visit', unitHi: 'विजिट', minOrder: 1, inStock: true, type: 'service',
    });
    await Product.create({
      id: 'p-svc-8', categoryId: catServices.id, subcategoryId: subCleaning.id,
      slug: 'window-cleaning-service', nameEn: 'Window Cleaning Service', nameHi: 'विंडो क्लीनिंग सर्विस',
      sku: 'SKU-SV-008', detailsEn: 'Interior and exterior window cleaning for offices and storefronts.',
      detailsHi: 'ऑफिस और स्टोरफ्रंट के लिए इंटीरियर और एक्सटीरियर विंडो क्लीनिंग।',
      price: 900.00, unitEn: 'visit', unitHi: 'विजिट', minOrder: 1, inStock: true, type: 'service',
    });

    console.log('Seeding complete!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding DB:', error);
    process.exit(1);
  }
}

seed();
