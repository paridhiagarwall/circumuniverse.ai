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

    const catAuto = await Category.create({
      id: 'cat-auto',
      slug: 'auto-parts',
      nameEn: 'Auto Parts',
      nameHi: 'ऑटो पार्ट्स',
      icon: '⚙️'
    });

    const catLube = await Category.create({
      id: 'cat-lube',
      slug: 'automotive-lubricants',
      nameEn: 'Automotive Lubricants',
      nameHi: 'ऑटोमोटिव लुब्रिकेंट',
      icon: '🛢️'
    });

    const subEngine = await Subcategory.create({
      id: 'sub-engine',
      categoryId: catAuto.id,
      slug: 'engine-parts',
      nameEn: 'Engine Parts',
      nameHi: 'इंजन पार्ट्स',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    const subFilters = await Subcategory.create({
      id: 'sub-filters',
      categoryId: catAuto.id,
      slug: 'filters',
      nameEn: 'Filters',
      nameHi: 'फ़िल्टर',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });

    const subNBC = await Subcategory.create({
      id: 'sub-nbc',
      categoryId: catLube.id,
      slug: 'nbc-lubricants',
      nameEn: 'NBC Lubricants',
      nameHi: 'एनबीसी लुब्रिकेंट',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    const subMAXO = await Subcategory.create({
      id: 'sub-maxo',
      categoryId: catLube.id,
      slug: 'maxo-lubricants',
      nameEn: 'MAXO Lubricants',
      nameHi: 'मैक्सो लुब्रिकेंट',
      image: 'https://images.unsplash.com/photo-1582216515820-2b102298c50e?q=80&w=600&auto=format&fit=crop'
    });

    const subBrakes = await Subcategory.create({
      id: 'sub-brakes',
      categoryId: catAuto.id,
      slug: 'brake-parts',
      nameEn: 'Brake Parts',
      nameHi: 'ब्रेक पार्ट्स',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    const subSuspension = await Subcategory.create({
      id: 'sub-suspension',
      categoryId: catAuto.id,
      slug: 'suspension-steering',
      nameEn: 'Suspension & Steering',
      nameHi: 'सस्पेंशन और स्टीयरिंग',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    const subElectricals = await Subcategory.create({
      id: 'sub-electricals',
      categoryId: catAuto.id,
      slug: 'electricals-lighting',
      nameEn: 'Electricals & Lighting',
      nameHi: 'इलेक्ट्रिकल्स और लाइटिंग',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });

    const subCastrol = await Subcategory.create({
      id: 'sub-castrol',
      categoryId: catLube.id,
      slug: 'castrol-lubricants',
      nameEn: 'Castrol Lubricants',
      nameHi: 'कैस्ट्रॉल लुब्रिकेंट',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-auto-1',
      categoryId: catAuto.id,
      subcategoryId: subEngine.id,
      slug: 'premium-spark-plug',
      nameEn: 'Premium Spark Plug',
      nameHi: 'प्रीमियम स्पार्क प्लग',
      sku: 'SKU-AP-001',
      detailsEn: 'High performance spark plug for heavy duty vehicles.',
      detailsHi: 'भारी वाहनों के लिए हाई परफॉर्मेंस स्पार्क प्लग।',
      price: 150.00,
      mrp: 200.00,
      unitEn: 'piece',
      unitHi: 'पीस',
      minOrder: 10,
      inStock: true,
      brand: 'Bosch',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-auto-2',
      categoryId: catAuto.id,
      subcategoryId: subEngine.id,
      slug: 'clutch-plate-assembly',
      nameEn: 'Clutch Plate Assembly',
      nameHi: 'क्लच प्लेट असेंबली',
      sku: 'SKU-AP-002',
      detailsEn: 'Durable clutch plate assembly for smooth gear shifting.',
      detailsHi: 'स्मूथ गियर शिफ्टिंग के लिए टिकाऊ क्लच प्लेट असेंबली।',
      price: 2500.00,
      mrp: 2800.00,
      unitEn: 'set',
      unitHi: 'सेट',
      minOrder: 2,
      inStock: true,
      brand: 'Valeo',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-auto-3',
      categoryId: catAuto.id,
      subcategoryId: subFilters.id,
      slug: 'oil-filter-x200',
      nameEn: 'Oil Filter X-200',
      nameHi: 'ऑयल फ़िल्टर एक्स-200',
      sku: 'SKU-AP-003',
      detailsEn: 'High efficiency oil filter.',
      detailsHi: 'हाई एफिशिएंसी तेल फ़िल्टर।',
      price: 250.00,
      mrp: 300.00,
      unitEn: 'piece',
      unitHi: 'पीस',
      minOrder: 5,
      inStock: true,
      brand: 'Purolator',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-lube-1',
      categoryId: catLube.id,
      subcategoryId: subNBC.id,
      slug: 'nbc-engine-oil-20w40',
      nameEn: 'NBC Engine Oil 20W-40 5L',
      nameHi: 'एनबीसी इंजन ऑयल 20W-40 5L',
      sku: 'SKU-AL-NBC-001',
      detailsEn: 'Premium NBC engine oil for tractors.',
      detailsHi: 'ट्रैक्टरों के लिए प्रीमियम एनबीसी इंजन ऑयल।',
      price: 1200.00,
      mrp: 1400.00,
      unitEn: 'can',
      unitHi: 'कैन',
      minOrder: 2,
      inStock: true,
      brand: 'NBC',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-lube-2',
      categoryId: catLube.id,
      subcategoryId: subNBC.id,
      slug: 'nbc-gear-oil-90w',
      nameEn: 'NBC Gear Oil 90W 1L',
      nameHi: 'एनबीसी गियर ऑयल 90W 1L',
      sku: 'SKU-AL-NBC-002',
      detailsEn: 'High viscosity NBC gear oil.',
      detailsHi: 'हाई विस्कोसिटी एनबीसी गियर तेल।',
      price: 350.00,
      mrp: 400.00,
      unitEn: 'bottle',
      unitHi: 'बोतल',
      minOrder: 5,
      inStock: true,
      brand: 'NBC',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-lube-3',
      categoryId: catLube.id,
      subcategoryId: subMAXO.id,
      slug: 'maxo-heavy-duty-grease',
      nameEn: 'MAXO Heavy Duty Grease 1kg',
      nameHi: 'मैक्सो हैवी ड्यूटी ग्रीस 1kg',
      sku: 'SKU-AL-MAXO-001',
      detailsEn: 'Industrial grade MAXO grease.',
      detailsHi: 'इंडस्ट्रियल ग्रेड मैक्सो ग्रीस।',
      price: 280.00,
      mrp: 320.00,
      unitEn: 'tub',
      unitHi: 'टब',
      minOrder: 4,
      inStock: true,
      brand: 'MAXO',
      image: 'https://images.unsplash.com/photo-1582216515820-2b102298c50e?q=80&w=600&auto=format&fit=crop'
    });

    await Product.create({
      id: 'p-lube-4',
      categoryId: catLube.id,
      subcategoryId: subMAXO.id,
      slug: 'maxo-coolant-1l',
      nameEn: 'MAXO Coolant 1L',
      nameHi: 'मैक्सो कूलेंट 1L',
      sku: 'SKU-AL-MAXO-002',
      detailsEn: 'Premium MAXO radiator coolant.',
      detailsHi: 'प्रीमियम मैक्सो रेडिएटर कूलेंट।',
      price: 180.00,
      mrp: 200.00,
      unitEn: 'bottle',
      unitHi: 'बोतल',
      minOrder: 10,
      inStock: true,
      brand: 'MAXO',
      image: 'https://images.unsplash.com/photo-1582216515820-2b102298c50e?q=80&w=600&auto=format&fit=crop'
    });

    // ── Additional Engine Parts ──────────────────────────────────────
    await Product.create({
      id: 'p-auto-4', categoryId: catAuto.id, subcategoryId: subEngine.id,
      slug: 'piston-ring-set', nameEn: 'Piston Ring Set', nameHi: 'पिस्टन रिंग सेट',
      sku: 'SKU-AP-004', detailsEn: 'Precision-fit piston ring set for diesel engines.',
      detailsHi: 'डीजल इंजनों के लिए सटीक-फिट पिस्टन रिंग सेट।',
      price: 850.00, mrp: 950.00, unitEn: 'set', unitHi: 'सेट', minOrder: 5,
      inStock: true, brand: 'Mahle',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-5', categoryId: catAuto.id, subcategoryId: subEngine.id,
      slug: 'timing-belt-kit', nameEn: 'Timing Belt Kit', nameHi: 'टाइमिंग बेल्ट किट',
      sku: 'SKU-AP-005', detailsEn: 'Complete timing belt kit with tensioner.',
      detailsHi: 'टेंशनर के साथ पूरी टाइमिंग बेल्ट किट।',
      price: 1650.00, mrp: 1850.00, unitEn: 'kit', unitHi: 'किट', minOrder: 3,
      inStock: true, brand: 'Gates',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    // ── Additional Filters ───────────────────────────────────────────
    await Product.create({
      id: 'p-auto-6', categoryId: catAuto.id, subcategoryId: subFilters.id,
      slug: 'air-filter-pro', nameEn: 'Air Filter Pro', nameHi: 'एयर फ़िल्टर प्रो',
      sku: 'SKU-AP-006', detailsEn: 'High-flow air filter for improved engine breathing.',
      detailsHi: 'बेहतर इंजन एयरफ्लो के लिए हाई-फ्लो एयर फ़िल्टर।',
      price: 320.00, mrp: 380.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 10,
      inStock: true, brand: 'Mann Filter',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-7', categoryId: catAuto.id, subcategoryId: subFilters.id,
      slug: 'fuel-filter-element', nameEn: 'Fuel Filter Element', nameHi: 'फ्यूल फ़िल्टर एलिमेंट',
      sku: 'SKU-AP-007', detailsEn: 'Fine-mesh fuel filter element, water-separating.',
      detailsHi: 'फाइन-मेश फ्यूल फ़िल्टर एलिमेंट, वाटर-सेपरेटिंग।',
      price: 280.00, mrp: 320.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 10,
      inStock: true, brand: 'Bosch',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });

    // ── Brake Parts ───────────────────────────────────────────────────
    await Product.create({
      id: 'p-auto-8', categoryId: catAuto.id, subcategoryId: subBrakes.id,
      slug: 'brake-pad-set-front', nameEn: 'Brake Pad Set (Front)', nameHi: 'ब्रेक पैड सेट (फ्रंट)',
      sku: 'SKU-BR-001', detailsEn: 'Low-dust ceramic brake pads, front axle.',
      detailsHi: 'लो-डस्ट सिरेमिक ब्रेक पैड, फ्रंट एक्सल।',
      price: 1100.00, mrp: 1250.00, unitEn: 'set', unitHi: 'सेट', minOrder: 4,
      inStock: true, brand: 'Brembo',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-9', categoryId: catAuto.id, subcategoryId: subBrakes.id,
      slug: 'brake-shoe-assembly', nameEn: 'Brake Shoe Assembly', nameHi: 'ब्रेक शू असेंबली',
      sku: 'SKU-BR-002', detailsEn: 'Rear brake shoe assembly for LCVs.',
      detailsHi: 'LCV के लिए रियर ब्रेक शू असेंबली।',
      price: 950.00, mrp: 1050.00, unitEn: 'set', unitHi: 'सेट', minOrder: 4,
      inStock: true, brand: 'Lucas-TVS',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-10', categoryId: catAuto.id, subcategoryId: subBrakes.id,
      slug: 'brake-disc-rotor', nameEn: 'Brake Disc Rotor', nameHi: 'ब्रेक डिस्क रोटर',
      sku: 'SKU-BR-003', detailsEn: 'Ventilated brake disc rotor, corrosion resistant.',
      detailsHi: 'वेंटिलेटेड ब्रेक डिस्क रोटर, जंग-रोधी।',
      price: 1400.00, mrp: 1600.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 2,
      inStock: true, brand: 'TVS',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    // ── Suspension & Steering ─────────────────────────────────────────
    await Product.create({
      id: 'p-auto-11', categoryId: catAuto.id, subcategoryId: subSuspension.id,
      slug: 'shock-absorber', nameEn: 'Shock Absorber', nameHi: 'शॉक एब्जॉर्बर',
      sku: 'SKU-SS-001', detailsEn: 'Gas-charged shock absorber, rear axle.',
      detailsHi: 'गैस-चार्ज्ड शॉक एब्जॉर्बर, रियर एक्सल।',
      price: 1800.00, mrp: 2000.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 2,
      inStock: true, brand: 'Gabriel',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-12', categoryId: catAuto.id, subcategoryId: subSuspension.id,
      slug: 'steering-tie-rod-end', nameEn: 'Steering Tie Rod End', nameHi: 'स्टीयरिंग टाई रॉड एंड',
      sku: 'SKU-SS-002', detailsEn: 'Heavy-duty tie rod end for precise steering.',
      detailsHi: 'सटीक स्टीयरिंग के लिए हैवी-ड्यूटी टाई रॉड एंड।',
      price: 620.00, mrp: 700.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 4,
      inStock: true, brand: 'Lemforder',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-13', categoryId: catAuto.id, subcategoryId: subSuspension.id,
      slug: 'leaf-spring-assembly', nameEn: 'Leaf Spring Assembly', nameHi: 'लीफ स्प्रिंग असेंबली',
      sku: 'SKU-SS-003', detailsEn: 'Multi-leaf spring assembly for load-carrying vehicles.',
      detailsHi: 'हैवी-लोड व्हीकल के लिए मल्टी-लीफ स्प्रिंग असेंबली।',
      price: 3200.00, mrp: 3600.00, unitEn: 'set', unitHi: 'सेट', minOrder: 1,
      inStock: true, brand: 'Rane',
      image: 'https://images.unsplash.com/photo-1486262715619-6708146fbdb7?q=80&w=600&auto=format&fit=crop'
    });

    // ── Electricals & Lighting ────────────────────────────────────────
    await Product.create({
      id: 'p-auto-14', categoryId: catAuto.id, subcategoryId: subElectricals.id,
      slug: 'headlight-assembly-led', nameEn: 'Headlight Assembly (LED)', nameHi: 'हेडलाइट असेंबली (LED)',
      sku: 'SKU-EL-001', detailsEn: 'Bright LED headlight assembly, weatherproof.',
      detailsHi: 'ब्राइट LED हेडलाइट असेंबली, मौसम-रोधी।',
      price: 1450.00, mrp: 1650.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 2,
      inStock: true, brand: 'Minda',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-15', categoryId: catAuto.id, subcategoryId: subElectricals.id,
      slug: 'battery-12v-65ah', nameEn: 'Battery 12V 65Ah', nameHi: 'बैटरी 12V 65Ah',
      sku: 'SKU-EL-002', detailsEn: 'Maintenance-free lead-acid battery, 65Ah.',
      detailsHi: 'मेंटेनेंस-फ्री लेड-एसिड बैटरी, 65Ah।',
      price: 5200.00, mrp: 5800.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 1,
      inStock: true, brand: 'Exide',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-16', categoryId: catAuto.id, subcategoryId: subElectricals.id,
      slug: 'alternator-assembly', nameEn: 'Alternator Assembly', nameHi: 'अल्टरनेटर असेंबली',
      sku: 'SKU-EL-003', detailsEn: 'High-output alternator, 12V 90A.',
      detailsHi: 'हाई-आउटपुट अल्टरनेटर, 12V 90A।',
      price: 4800.00, mrp: 5400.00, unitEn: 'piece', unitHi: 'पीस', minOrder: 1,
      inStock: true, brand: 'Bosch',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-auto-17', categoryId: catAuto.id, subcategoryId: subElectricals.id,
      slug: 'wiring-harness-kit', nameEn: 'Wiring Harness Kit', nameHi: 'वायरिंग हार्नेस किट',
      sku: 'SKU-EL-004', detailsEn: 'Complete wiring harness kit, colour-coded.',
      detailsHi: 'पूरी वायरिंग हार्नेस किट, रंग-कोडित।',
      price: 2100.00, mrp: 2400.00, unitEn: 'kit', unitHi: 'किट', minOrder: 1,
      inStock: false, brand: 'Lucas-TVS',
      image: 'https://images.unsplash.com/photo-1599818815190-6ec84d283626?q=80&w=600&auto=format&fit=crop'
    });

    // ── Additional NBC Lubricants ─────────────────────────────────────
    await Product.create({
      id: 'p-lube-5', categoryId: catLube.id, subcategoryId: subNBC.id,
      slug: 'nbc-hydraulic-oil-68', nameEn: 'NBC Hydraulic Oil 68 5L', nameHi: 'एनबीसी हाइड्रोलिक ऑयल 68 5L',
      sku: 'SKU-AL-NBC-003', detailsEn: 'Anti-wear hydraulic oil for tractor implements.',
      detailsHi: 'ट्रैक्टर उपकरणों के लिए एंटी-वियर हाइड्रोलिक ऑयल।',
      price: 950.00, mrp: 1100.00, unitEn: 'can', unitHi: 'कैन', minOrder: 2,
      inStock: true, brand: 'NBC',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    // ── Additional MAXO Lubricants ─────────────────────────────────────
    await Product.create({
      id: 'p-lube-6', categoryId: catLube.id, subcategoryId: subMAXO.id,
      slug: 'maxo-brake-fluid-dot4', nameEn: 'MAXO Brake Fluid DOT4 500ml', nameHi: 'मैक्सो ब्रेक फ्लुइड DOT4 500ml',
      sku: 'SKU-AL-MAXO-003', detailsEn: 'High boiling-point DOT4 brake fluid.',
      detailsHi: 'हाई बॉयलिंग-पॉइंट DOT4 ब्रेक फ्लुइड।',
      price: 220.00, mrp: 250.00, unitEn: 'bottle', unitHi: 'बोतल', minOrder: 10,
      inStock: true, brand: 'MAXO',
      image: 'https://images.unsplash.com/photo-1582216515820-2b102298c50e?q=80&w=600&auto=format&fit=crop'
    });

    // ── Castrol Lubricants ──────────────────────────────────────────────
    await Product.create({
      id: 'p-lube-7', categoryId: catLube.id, subcategoryId: subCastrol.id,
      slug: 'castrol-crb-turbomax-15w40', nameEn: 'Castrol CRB Turbomax 15W-40 5L', nameHi: 'कैस्ट्रॉल CRB टर्बोमैक्स 15W-40 5L',
      sku: 'SKU-AL-CAS-001', detailsEn: 'Turbo-diesel engine oil for commercial vehicles.',
      detailsHi: 'कमर्शियल वाहनों के लिए टर्बो-डीजल इंजन ऑयल।',
      price: 1550.00, mrp: 1750.00, unitEn: 'can', unitHi: 'कैन', minOrder: 2,
      inStock: true, brand: 'Castrol',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-lube-8', categoryId: catLube.id, subcategoryId: subCastrol.id,
      slug: 'castrol-grease-ep2', nameEn: 'Castrol Grease EP2 500g', nameHi: 'कैस्ट्रॉल ग्रीस EP2 500g',
      sku: 'SKU-AL-CAS-002', detailsEn: 'Extreme-pressure multi-purpose grease.',
      detailsHi: 'एक्सट्रीम-प्रेशर मल्टी-पर्पज ग्रीस।',
      price: 240.00, mrp: 270.00, unitEn: 'tub', unitHi: 'टब', minOrder: 5,
      inStock: true, brand: 'Castrol',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });
    await Product.create({
      id: 'p-lube-9', categoryId: catLube.id, subcategoryId: subCastrol.id,
      slug: 'castrol-atf-dexron-iii', nameEn: 'Castrol ATF Dexron III 1L', nameHi: 'कैस्ट्रॉल ATF डेक्सरॉन III 1L',
      sku: 'SKU-AL-CAS-003', detailsEn: 'Automatic transmission fluid, Dexron III spec.',
      detailsHi: 'ऑटोमैटिक ट्रांसमिशन फ्लुइड, डेक्सरॉन III स्पेक।',
      price: 480.00, mrp: 550.00, unitEn: 'bottle', unitHi: 'बोतल', minOrder: 5,
      inStock: true, brand: 'Castrol',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    console.log('Seeding complete!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding DB:', error);
    process.exit(1);
  }
}

seed();
