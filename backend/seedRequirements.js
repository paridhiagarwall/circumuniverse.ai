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
      nameHi: 'ऑटोमोटिव स्नेहक',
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
      nameHi: 'एनबीसी स्नेहक',
      image: 'https://images.unsplash.com/photo-1596767512702-8692582cb691?q=80&w=600&auto=format&fit=crop'
    });

    const subMAXO = await Subcategory.create({
      id: 'sub-maxo',
      categoryId: catLube.id,
      slug: 'maxo-lubricants',
      nameEn: 'MAXO Lubricants',
      nameHi: 'मैक्सो स्नेहक',
      image: 'https://images.unsplash.com/photo-1582216515820-2b102298c50e?q=80&w=600&auto=format&fit=crop'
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
      detailsHi: 'भारी वाहनों के लिए उच्च प्रदर्शन स्पार्क प्लग।',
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
      detailsHi: 'सुचारू गियर शिफ्टिंग के लिए टिकाऊ क्लच प्लेट असेंबली।',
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
      nameHi: 'तेल फ़िल्टर एक्स-200',
      sku: 'SKU-AP-003',
      detailsEn: 'High efficiency oil filter.',
      detailsHi: 'उच्च दक्षता वाला तेल फ़िल्टर।',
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
      detailsHi: 'उच्च चिपचिपाहट एनबीसी गियर तेल।',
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
      detailsHi: 'औद्योगिक ग्रेड मैक्सो ग्रीस।',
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

    console.log('Seeding complete!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding DB:', error);
    process.exit(1);
  }
}

seed();
