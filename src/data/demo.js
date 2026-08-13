export const categories = [
  { 
    id: 'cat1', nameEn: 'Agriculture', nameHi: 'कृषि', icon: '🌾',
    subcategories: [
      { id: 'sub1_1', nameEn: 'Pumps & Motors', nameHi: 'पंप और मोटर' },
      { id: 'sub1_2', nameEn: 'Fertilizers', nameHi: 'उर्वरक' },
      { id: 'sub1_3', nameEn: 'Seeds', nameHi: 'बीज' },
      { id: 'sub1_4', nameEn: 'Pesticides', nameHi: 'कीटनाशक' }
    ]
  },
  { 
    id: 'cat2', nameEn: 'Hardware', nameHi: 'हार्डवेयर', icon: '🔩',
    subcategories: [
      { id: 'sub2_1', nameEn: 'Fasteners', nameHi: 'फास्टनर्स (कील, पेंच)' },
      { id: 'sub2_2', nameEn: 'Tools', nameHi: 'औज़ार' },
      { id: 'sub2_3', nameEn: 'Pipes & Fittings', nameHi: 'पाइप और फिटिंग' }
    ]
  },
  { 
    id: 'cat3', nameEn: 'Auto Parts', nameHi: 'ऑटो पार्ट्स', icon: '🚜',
    subcategories: [
      { id: 'sub3_1', nameEn: 'Engine Oils', nameHi: 'इंजन ऑयल' },
      { id: 'sub3_2', nameEn: 'Tyres', nameHi: 'टायर' },
      { id: 'sub3_3', nameEn: 'Batteries', nameHi: 'बैटरी' },
      { id: 'sub3_4', nameEn: 'Filters', nameHi: 'फ़िल्टर' }
    ]
  },
  { 
    id: 'cat4', nameEn: 'Construction', nameHi: 'निर्माण', icon: '🏗️',
    subcategories: [
      { id: 'sub4_1', nameEn: 'Cement', nameHi: 'सीमेंट' },
      { id: 'sub4_2', nameEn: 'Steel & TMT', nameHi: 'स्टील और TMT' },
      { id: 'sub4_3', nameEn: 'Paint', nameHi: 'पेंट' }
    ]
  },
  {
    id: 'cat5', nameEn: 'Electrical', nameHi: 'बिजली', icon: '⚡',
    subcategories: [
      { id: 'sub5_1', nameEn: 'Wires & Cables', nameHi: 'तार और केबल' },
      { id: 'sub5_2', nameEn: 'Switchgear', nameHi: 'स्विचगियर' }
    ]
  },
  {
    id: 'cat6', nameEn: 'Plumbing', nameHi: 'प्लंबिंग', icon: '🔧',
    subcategories: [
      { id: 'sub6_1', nameEn: 'PVC Pipes', nameHi: 'PVC पाइप' },
      { id: 'sub6_2', nameEn: 'Valves & Taps', nameHi: 'वाल्व और टोंटी' }
    ]
  }
];

export const products = [
  {
    id: 'p1', categoryId: 'cat1', subcategoryId: 'sub1_1',
    nameEn: 'Submersible Water Pump 1HP', nameHi: 'सबमर्सिबल पानी पंप 1HP',
    descEn: 'High-efficiency submersible pump ideal for borewell/tubewell. 1HP single-phase motor, max head 120ft.',
    descHi: 'बोरवेल/ट्यूबवेल के लिए उच्च-दक्षता सबमर्सिबल पंप। 1HP सिंगल-फेज मोटर, अधिकतम हेड 120 फीट।',
    price: 4500, image: 'https://images.unsplash.com/photo-1617711200216-56041a7d65b7?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Piece', unitHi: 'पीस', inStock: true, minOrder: 1,
    brand: 'Kirloskar', ordersCount: 142
  },
  {
    id: 'p2', categoryId: 'cat3', subcategoryId: 'sub3_1',
    nameEn: 'Tractor Engine Oil 5L (SAE 20W-50)', nameHi: 'ट्रैक्टर इंजन ऑयल 5L (SAE 20W-50)',
    descEn: 'Premium mineral engine oil formulated for tractors and agricultural equipment.',
    descHi: 'ट्रैक्टर और कृषि उपकरणों के लिए प्रीमियम मिनरल इंजन ऑयल।',
    price: 1200, image: 'https://images.unsplash.com/photo-1601362840469-51e4d8d58785?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Can', unitHi: 'कैन', inStock: true, minOrder: 1,
    brand: 'Castrol', ordersCount: 289
  },
  {
    id: 'p3', categoryId: 'cat4', subcategoryId: 'sub4_1',
    nameEn: 'Portland Cement 50kg (OPC 53 Grade)', nameHi: 'पोर्टलैंड सीमेंट 50kg (OPC 53 ग्रेड)',
    descEn: 'Ordinary Portland Cement 53 Grade. Suitable for all types of RCC and masonry work.',
    descHi: 'साधारण पोर्टलैंड सीमेंट 53 ग्रेड। सभी प्रकार के RCC और चिनाई कार्य के लिए उपयुक्त।',
    price: 380, image: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Bag', unitHi: 'बोरी', inStock: true, minOrder: 10,
    brand: 'UltraTech', ordersCount: 512
  },
  {
    id: 'p4', categoryId: 'cat2', subcategoryId: 'sub2_1',
    nameEn: 'Iron Nails 2 Inch (1kg)', nameHi: 'लोहे की कील 2 इंच (1kg)',
    descEn: 'Mild steel wire nails, 2 inch. Smooth shank for general carpentry and construction.',
    descHi: 'माइल्ड स्टील तार कील, 2 इंच। सामान्य बढ़ईगीरी और निर्माण के लिए।',
    price: 80, image: 'https://images.unsplash.com/photo-1581452994462-2a781b4d0016?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Kg', unitHi: 'किलो', inStock: true, minOrder: 5,
    brand: 'Generic', ordersCount: 78
  },
  {
    id: 'p5', categoryId: 'cat1', subcategoryId: 'sub1_2',
    nameEn: 'Urea Fertilizer 45kg (Neem Coated)', nameHi: 'यूरिया उर्वरक 45kg (नीम लेपित)',
    descEn: 'Neem coated urea for slow release nitrogen. Government approved formulation.',
    descHi: 'धीमी गति से नाइट्रोजन छोड़ने के लिए नीम लेपित यूरिया। सरकार द्वारा अनुमोदित।',
    price: 266, image: 'https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Bag', unitHi: 'बोरी', inStock: true, minOrder: 5,
    brand: 'IFFCO', ordersCount: 367
  },
  {
    id: 'p6', categoryId: 'cat3', subcategoryId: 'sub3_3',
    nameEn: 'Exide Tractor Battery 88Ah', nameHi: 'Exide ट्रैक्टर बैटरी 88Ah',
    descEn: 'Heavy duty 12V 88Ah battery for tractors. 18-month warranty.',
    descHi: 'ट्रैक्टर के लिए हेवी ड्यूटी 12V 88Ah बैटरी। 18 महीने की वारंटी।',
    price: 7200, image: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Piece', unitHi: 'पीस', inStock: false, minOrder: 1,
    brand: 'Exide', ordersCount: 45
  },
  {
    id: 'p7', categoryId: 'cat4', subcategoryId: 'sub4_2',
    nameEn: 'TMT Steel Bar Fe500 (12mm per kg)', nameHi: 'TMT स्टील बार Fe500 (12mm प्रति किलो)',
    descEn: 'IS:1786 compliant Fe500D grade TMT bars for RCC construction.',
    descHi: 'RCC निर्माण के लिए IS:1786 के अनुसार Fe500D ग्रेड TMT बार।',
    price: 62, image: 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Kg', unitHi: 'किलो', inStock: true, minOrder: 100,
    brand: 'TATA Steel', ordersCount: 198
  },
  {
    id: 'p8', categoryId: 'cat2', subcategoryId: 'sub2_3',
    nameEn: 'UPVC Pipe 4 inch 6M (Class 4)', nameHi: 'UPVC पाइप 4 इंच 6M (क्लास 4)',
    descEn: 'ISI marked UPVC pipes for water supply. Class 4 pressure rating.',
    descHi: 'पानी की आपूर्ति के लिए ISI मार्क UPVC पाइप। क्लास 4 प्रेशर रेटिंग।',
    price: 950, image: 'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Piece', unitHi: 'पीस', inStock: true, minOrder: 5,
    brand: 'Finolex', ordersCount: 92
  },
  {
    id: 'p9', categoryId: 'cat1', subcategoryId: 'sub1_1',
    nameEn: 'Monoblock Pump 0.5HP', nameHi: 'मोनोब्लॉक पंप 0.5HP',
    descEn: 'Centrifugal monoblock pump for surface water supply. 0.5HP, single phase.',
    descHi: 'सतह जल आपूर्ति के लिए सेंट्रीफ्यूगल मोनोब्लॉक पंप। 0.5HP, सिंगल फेज।',
    price: 2200, image: 'https://images.unsplash.com/photo-1565793979680-2e0c0aed5c49?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Piece', unitHi: 'पीस', inStock: true, minOrder: 1,
    brand: 'CRI', ordersCount: 88
  },
  {
    id: 'p10', categoryId: 'cat5', subcategoryId: 'sub5_1',
    nameEn: 'FR Wire 1.5mm 90m (Red)', nameHi: 'FR वायर 1.5mm 90m (लाल)',
    descEn: 'ISI marked flame retardant copper wire 1.5 sq mm for household wiring.',
    descHi: 'घरेलू वायरिंग के लिए ISI मार्क फ्लेम रिटार्डेंट कॉपर वायर 1.5 वर्ग मिमी।',
    price: 680, image: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=400&q=80',
    unitEn: 'Roll', unitHi: 'रोल', inStock: true, minOrder: 1,
    brand: 'Polycab', ordersCount: 231
  }
];

export const demoOrders = [
  {
    id: 'ORD-1029', date: '2026-08-10', deliveryDate: '2026-08-15', orderType: 'now',
    status: 'Processing', statusHi: 'प्रक्रियाधीन',
    paymentStatus: 'Partially Paid', paymentStatusHi: 'आंशिक भुगतान',
    paymentMethod: 'UPI', sneGet: 'SNE-GET-X992',
    gstNumber: '27AAPFU0939F1ZV', gstAmount: 1026, total: 5700, advance: 1000,
    items: [
      { nameEn: 'Submersible Water Pump 1HP', nameHi: 'सबमर्सिबल पानी पंप 1HP', qty: 1, price: 4500, type: 'catalog', catName: 'Agriculture', subcatName: 'Pumps & Motors' },
      { nameEn: 'Tractor Engine Oil 5L', nameHi: 'ट्रैक्टर इंजन ऑयल 5L', qty: 1, price: 1200, type: 'catalog', catName: 'Auto Parts', subcatName: 'Engine Oils' }
    ],
    timeline: [
      { label: 'Order Placed', labelHi: 'ऑर्डर दिया', date: '2026-08-10', done: true },
      { label: 'Processing', labelHi: 'प्रक्रियाधीन', date: '2026-08-11', done: true },
      { label: 'Dispatched', labelHi: 'भेजा गया', date: '', done: false },
      { label: 'Delivered', labelHi: 'डिलीवर हुआ', date: '', done: false }
    ]
  },
  {
    id: 'ORD-1004', date: '2026-07-28', deliveryDate: '2026-08-02', orderType: 'later',
    status: 'Delivered', statusHi: 'डिलीवर हुआ',
    paymentStatus: 'Paid', paymentStatusHi: 'भुगतान हुआ',
    paymentMethod: 'Cash', sneGet: 'SNE-GET-A441',
    gstNumber: '', gstAmount: 0, total: 3800, advance: 0,
    items: [
      { nameEn: 'Portland Cement 50kg (OPC 53 Grade)', nameHi: 'पोर्टलैंड सीमेंट 50kg', qty: 10, price: 380, type: 'catalog', catName: 'Construction', subcatName: 'Cement' }
    ],
    timeline: [
      { label: 'Order Placed', labelHi: 'ऑर्डर दिया', date: '2026-07-28', done: true },
      { label: 'Processing', labelHi: 'प्रक्रियाधीन', date: '2026-07-29', done: true },
      { label: 'Dispatched', labelHi: 'भेजा गया', date: '2026-07-31', done: true },
      { label: 'Delivered', labelHi: 'डिलीवर हुआ', date: '2026-08-02', done: true }
    ]
  },
  {
    id: 'ORD-0981', date: '2026-07-15', deliveryDate: '2026-07-20', orderType: 'now',
    status: 'Cancelled', statusHi: 'रद्द',
    paymentStatus: 'Payment Due', paymentStatusHi: 'भुगतान बाकी',
    paymentMethod: 'Advance', sneGet: 'SNE-GET-B220',
    gstNumber: '', gstAmount: 0, total: 7200, advance: 1440,
    items: [
      { nameEn: 'Exide Tractor Battery 88Ah', nameHi: 'Exide ट्रैक्टर बैटरी 88Ah', qty: 1, price: 7200, type: 'catalog', catName: 'Auto Parts', subcatName: 'Batteries' }
    ],
    timeline: [
      { label: 'Order Placed', labelHi: 'ऑर्डर दिया', date: '2026-07-15', done: true },
      { label: 'Processing', labelHi: 'प्रक्रियाधीन', date: '2026-07-15', done: true },
      { label: 'Dispatched', labelHi: 'भेजा गया', date: '', done: false },
      { label: 'Delivered', labelHi: 'डिलीवर हुआ', date: '', done: false }
    ]
  }
];

export const analyticsData = {
  // Order counts
  totalOrders: 3,
  activeOrders: 1,
  delivered: 1,
  cancelled: 1,
  failed: 0,

  // Payment (₹ amounts)
  totalSpent: 16700,
  paidAmount: 8800,
  pendingDues: 6700,
  advancePaid: 2440,
  savedAmount: 1200,
  gstPaid: 1026,
  avgOrderValue: 5567,

  // Delivery performance
  onTimeDeliveries: 1,
  lateDeliveries: 0,
  avgDeliveryDays: 5,

  // Order type split
  immediateOrders: 2,
  scheduledOrders: 1,

  // Monthly trend
  monthlyOrders: [
    { month: 'Mar', count: 0, spent: 0 },
    { month: 'Apr', count: 0, spent: 0 },
    { month: 'May', count: 0, spent: 0 },
    { month: 'Jun', count: 0, spent: 0 },
    { month: 'Jul', count: 2, spent: 11000 },
    { month: 'Aug', count: 1, spent: 5700 },
  ],

  // Top categories by spend
  categorySpend: [
    { nameEn: 'Auto Parts', nameHi: 'ऑटो पार्ट्स', spent: 8400, orders: 2, color: '#2563eb', icon: '🚜' },
    { nameEn: 'Agriculture', nameHi: 'कृषि', spent: 5700, orders: 1, color: '#f97316', icon: '🌾' },
    { nameEn: 'Construction', nameHi: 'निर्माण', spent: 3800, orders: 1, color: '#7c3aed', icon: '🏗️' },
  ],

  // Most re-ordered products
  topProducts: [
    { nameEn: 'Portland Cement 50kg', nameHi: 'पोर्टलैंड सीमेंट 50kg', timesOrdered: 2, lastOrdered: '2026-07-28', totalQty: 20 },
    { nameEn: 'Tractor Engine Oil 5L', nameHi: 'ट्रैक्टर इंजन ऑयल 5L', timesOrdered: 1, lastOrdered: '2026-08-10', totalQty: 1 },
    { nameEn: 'Exide Battery 88Ah', nameHi: 'Exide बैटरी 88Ah', timesOrdered: 1, lastOrdered: '2026-07-15', totalQty: 1 },
  ],

  // Activity feed
  recentActivity: [
    { messageEn: 'ORD-1029 is being processed', messageHi: 'ORD-1029 प्रक्रियाधीन है', date: '2026-08-11', color: '#f97316', icon: '📦' },
    { messageEn: 'Advance ₹1,000 paid for ORD-1029', messageHi: 'ORD-1029 के लिए ₹1,000 अग्रिम भुगतान', date: '2026-08-10', color: '#2563eb', icon: '💳' },
    { messageEn: 'ORD-1004 delivered on 2 Aug', messageHi: 'ORD-1004 2 अगस्त को डिलीवर हुआ', date: '2026-08-02', color: '#16a34a', icon: '✅' },
    { messageEn: 'ORD-0981 was cancelled', messageHi: 'ORD-0981 रद्द हो गया', date: '2026-07-15', color: '#6b7280', icon: '❌' },
  ],
};

export const indianStates = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Telangana', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal'
];

export const GST_RATE = 0.18; // 18%
export const BACKDATE_DAYS = 0; // 0 = no past dates allowed for delivery
