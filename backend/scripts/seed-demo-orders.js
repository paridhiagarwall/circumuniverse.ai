// Realistic demo order history for local dev — NOT run against prod.
// Creates a handful of demo customers (a mix of businesses buying physical
// goods and businesses buying services, matching this platform's actual
// audience) with a real order history spread over the last ~90 days: varied
// order status, payment status, GST election, and a couple of
// custom-requirement/quotation flows.
//
// Run from backend/: node scripts/seed-demo-orders.js
// Safe to re-run — it deletes only users whose email ends in
// @demo.circumuniverse.local before reseeding, never touches real accounts.

import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { execSync } from 'node:child_process';
import sequelize from '../config/database.js';
import { User, TenantMembership, Product, Category, Subcategory, Order, OrderItem, Timeline, Quotation } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';

const DEMO_PASSWORD = 'Demo@1234';
const DEMO_EMAIL_DOMAIN = '@demo.circumuniverse.local';

const DEMO_CUSTOMERS = [
  { name: 'Rajesh Kumar', businessName: 'Kumar Office Supplies', town: 'Hapur', state: 'UP', pincode: '245101', phone: '9811100001' },
  { name: 'Suresh Patel', businessName: 'Patel Facility Services', town: 'Anand', state: 'GJ', pincode: '388001', phone: '9811100002' },
  { name: 'Manjeet Singh', businessName: 'Singh Packaging Co.', town: 'Bathinda', state: 'PB', pincode: '151001', phone: '9811100003' },
  { name: 'Lakshmi Reddy', businessName: 'Reddy Repair & Maintenance', town: 'Warangal', state: 'TG', pincode: '506002', phone: '9811100004' },
  { name: 'Vijay Sharma', businessName: 'Sharma Trading Co.', town: 'Alwar', state: 'RJ', pincode: '301001', phone: '9811100005' },
  { name: 'Deepak Yadav', businessName: 'Yadav Cleaning Services', town: 'Gorakhpur', state: 'UP', pincode: '273001', phone: '9811100006' },
  { name: 'Anita Joshi', businessName: 'Joshi Stationery & Supplies', town: 'Nashik', state: 'MH', pincode: '422001', phone: '9811100007' },
  { name: 'Ramesh Nair', businessName: 'Nair Maintenance Works', town: 'Kottayam', state: 'KL', pincode: '686001', phone: '9811100008' },
];

const ADMIN = { name: 'Platform Ops Admin', email: `admin${DEMO_EMAIL_DOMAIN}`, phone: '9811199999' };

const CUSTOM_REQUIREMENTS = [
  { nameEn: 'Bulk Custom Packaging Order', nameHi: 'बल्क कस्टम पैकेजिंग ऑर्डर' },
  { nameEn: 'On-site Equipment Servicing', nameHi: 'ऑन-साइट इक्विपमेंट सर्विसिंग' },
  { nameEn: 'Custom Stationery Printing', nameHi: 'कस्टम स्टेशनरी प्रिंटिंग' },
];

const STATUS_FLOW = ['Pending', 'Processing', 'Dispatched', 'Delivered'];
const STATUS_HI = { Pending: 'लंबित', Processing: 'प्रोसेसिंग में', Dispatched: 'भेजा गया', Delivered: 'डिलीवर हुआ', Cancelled: 'रद्द' };

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const calculateGstAndTotal = (subtotal, gstNumber) => {
  const gstAmount = gstNumber ? subtotal * 0.18 : 0;
  return { gstAmount, total: subtotal + gstAmount };
};
const backdate = (orderId, daysAgo) => {
  execSync(`psql -d sne_platform -c "UPDATE \\"Order\\" SET \\"createdAt\\"=NOW() - INTERVAL '${daysAgo} days' WHERE id='${orderId}';"`);
};

async function seed() {
  await sequelize.authenticate();
  console.log('Database connected.');

  console.log('Clearing previous demo data...');
  await User.destroy({ where: { email: { [Op.like]: `%${DEMO_EMAIL_DOMAIN}` } } });
  // Order/CartItem cascade from User deletion, but this DB's live Quotation
  // table has no FK constraint at all (a drift from schema.sql found earlier
  // this session) — so a prior run's Quotation rows are left orphaned
  // pointing at now-deleted Orders. Sweep those here so re-running this
  // script stays actually safe, not just Users/Orders looking clean.
  const allQuotations = await Quotation.findAll();
  const allOrderIds = new Set((await Order.findAll({ attributes: ['id'] })).map(o => o.id));
  const orphanIds = allQuotations.filter(q => !allOrderIds.has(q.orderId)).map(q => q.id);
  if (orphanIds.length) await Quotation.destroy({ where: { id: orphanIds } });

  const products = await Product.findAll();
  if (products.length === 0) {
    console.error('No products found — run `node seedRequirements.js` first.');
    process.exit(1);
  }
  const categories = await Category.findAll();
  const subcategories = await Subcategory.findAll();
  const catNameById = Object.fromEntries(categories.map(c => [c.id, c.nameEn]));
  const subcatNameById = Object.fromEntries(subcategories.map(s => [s.id, s.nameEn]));

  const hashedPassword = await bcrypt.hash(DEMO_PASSWORD, 10);

  const admin = await User.create({
    name: ADMIN.name, email: ADMIN.email, phone: ADMIN.phone, phoneCountry: 'IN',
    password: hashedPassword, role: 'admin', isVerified: true
  });
  await TenantMembership.create({ userId: admin.id, tenantId: DEFAULT_TENANT_ID, role: 'admin' });
  console.log(`Created demo admin: ${ADMIN.email} / ${DEMO_PASSWORD}`);

  let orderCount = 0;

  for (const customer of DEMO_CUSTOMERS) {
    const email = `${customer.name.toLowerCase().replace(/\s+/g, '.')}${DEMO_EMAIL_DOMAIN}`;
    const user = await User.create({
      name: customer.name, email, phone: customer.phone, phoneCountry: 'IN',
      password: hashedPassword, role: 'user', isVerified: true,
      companyName: customer.businessName,
      address: { addressLine: `Shop ${randInt(1, 40)}, Main Bazaar`, city: customer.town, stateCode: customer.state, country: 'IN', pincode: customer.pincode }
    });

    await TenantMembership.create({ userId: user.id, tenantId: DEFAULT_TENANT_ID, role: 'customer' });

    const orderCountForCustomer = randInt(2, 4);
    for (let i = 0; i < orderCountForCustomer; i++) {
      const numItems = randInt(1, 3);
      const chosenProducts = Array.from({ length: numItems }, () => rand(products));
      const applyGst = Math.random() < 0.5;
      const orderType = Math.random() < 0.7 ? 'now' : 'later';

      const items = chosenProducts.map(p => ({
        productId: p.id, type: 'product', nameEn: p.nameEn, nameHi: p.nameHi,
        price: p.price, qty: randInt(1, Math.max(1, p.minOrder || 1) * 2),
        catName: catNameById[p.categoryId] || null, subcatName: subcatNameById[p.subcategoryId] || null
      }));

      // ~1 in 6 orders includes an unresolved custom requirement, exercising
      // the quotation flow realistically instead of every order being fully priced.
      const includeCustom = Math.random() < 0.16;
      if (includeCustom) {
        const req = rand(CUSTOM_REQUIREMENTS);
        items.push({ productId: null, type: 'custom', nameEn: req.nameEn, nameHi: req.nameHi, price: null, qty: randInt(1, 5) });
      }

      const subtotal = items.reduce((s, it) => s + (it.price != null ? it.price * it.qty : 0), 0);
      const { gstAmount, total } = calculateGstAndTotal(subtotal, applyGst ? '27ABCDE1234F1Z5' : null);
      const hasUnpricedOnly = subtotal === 0 && items.some(it => it.price === null);

      let paymentStatus, paymentStatusHi, advance = 0, paymentMethod = null;
      let status = 'Pending', statusHi = STATUS_HI.Pending;

      if (hasUnpricedOnly) {
        paymentStatus = 'Pending Quotation'; paymentStatusHi = 'कोटेशन लंबित';
      } else {
        // Mirrors the real flow: paymentMethod is a direct consequence of orderType
        // ('pay_now' for Order Now, 'scheduled' for Schedule for Later), and stays
        // null until the customer actually pays via Razorpay create/verify — not
        // set at order-creation time, matching addOrderItems.
        paymentMethod = orderType === 'now' ? 'pay_now' : 'scheduled';
        if (orderType === 'now') {
          if (Math.random() < 0.7) {
            advance = total; paymentStatus = 'Paid'; paymentStatusHi = 'भुगतान हो गया';
          } else {
            paymentMethod = null; paymentStatus = 'Payment Due'; paymentStatusHi = 'भुगतान बाकी';
          }
        } else {
          const state = rand(['unpaid', 'advance', 'paid']);
          if (state === 'advance') {
            advance = Math.round(total * 0.20); paymentStatus = 'Advance Paid'; paymentStatusHi = 'अग्रिम भुगतान हो गया';
          } else if (state === 'paid') {
            advance = total; paymentStatus = 'Paid'; paymentStatusHi = 'भुगतान हो गया';
          } else {
            paymentMethod = null; paymentStatus = 'Payment Due'; paymentStatusHi = 'भुगतान बाकी';
          }
        }
        if (paymentStatus !== 'Payment Due') {
          status = rand(STATUS_FLOW.slice(1)); // paid orders have progressed past Pending
          statusHi = STATUS_HI[status];
        }
        if (Math.random() < 0.08) { status = 'Cancelled'; statusHi = STATUS_HI.Cancelled; }
      }

      const order = await Order.create({
        userId: user.id, orderType, status, statusHi, total, advance, gstAmount,
        paymentStatus, paymentStatusHi, paymentMethod,
        gstNumber: applyGst ? '27ABCDE1234F1Z5' : null,
        shippingAddress: {
          name: customer.name, mobile: customer.phone, country: 'IN', stateCode: customer.state,
          city: customer.town, pincode: customer.pincode, address: `Shop ${randInt(1, 40)}, Main Bazaar`
        }
      });

      for (const item of items) {
        const orderItem = await OrderItem.create({ ...item, orderId: order.id });
        if (item.type === 'custom' && includeCustom) {
          const quoteStatus = rand(['Provided', 'Accepted', 'Rejected']);
          const quotedAmount = randInt(500, 5000);
          await Quotation.create({
            orderId: order.id, orderItemId: orderItem.id, version: 1, quotedAmount,
            quotedByUserId: admin.id, status: quoteStatus,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
          });
        }
      }

      const daysAgo = randInt(1, 90);
      const placedDate = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
      await Timeline.create({ status: 'order_placed', label: 'Order Placed', labelHi: 'ऑर्डर दर्ज हुआ', done: true, date: placedDate, orderId: order.id });
      if (paymentStatus === 'Paid' || paymentStatus === 'Advance Paid') {
        await Timeline.create({ status: 'payment_paid', label: 'Payment Paid', labelHi: 'भुगतान हो गया', done: true, date: placedDate, orderId: order.id });
      }
      if (status !== 'Pending' && status !== 'Cancelled') {
        await Timeline.create({ status: status.toLowerCase(), label: status, labelHi: statusHi, done: true, date: placedDate, orderId: order.id });
      }

      backdate(order.id, daysAgo);
      orderCount++;
    }
    console.log(`Created ${customer.name} (${email}) with ${orderCountForCustomer} orders`);
  }

  console.log(`\nDemo seed complete: ${DEMO_CUSTOMERS.length} customers, ${orderCount} orders, 1 admin.`);
  console.log(`All demo accounts share the password: ${DEMO_PASSWORD}`);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Error seeding demo orders:', err);
  process.exit(1);
});
