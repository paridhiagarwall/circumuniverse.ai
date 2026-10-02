import { Order, OrderItem, Invoice, ProductTax, User, sequelize } from '../models/index.js';
import { getSetting } from '../utils/settings.js';
import { buyerStateCode, splitTax, financialYear } from '../utils/gst.js';

const round2 = (n) => Math.round(n * 100) / 100;

export const sellerProblem = (seller) => {
  const missing = ['legalName', 'gstin', 'address', 'stateCode', 'invoicePrefix'].filter((f) => !seller[f]);
  if (missing.length) return `Seller details are incomplete (${missing.join(', ')})`;
  if (seller.gstin.slice(0, 2) !== seller.stateCode) return 'Seller GSTIN does not match the seller state code';
  return null;
};

// Next gap-free number for a kind within a financial year. The upsert is one
// atomic statement, so two concurrent issues can never get the same number.
export const nextDocumentNumber = async (kind, prefix, transaction, when = new Date()) => {
  const fy = financialYear(when);
  const [rows] = await sequelize.query(
    `INSERT INTO "InvoiceCounter" ("kind", "fy", "last") VALUES (:kind, :fy, 1)
     ON CONFLICT ("kind", "fy") DO UPDATE SET "last" = "InvoiceCounter"."last" + 1
     RETURNING "last"`,
    { replacements: { kind, fy }, transaction }
  );
  return `${prefix}/${fy}/${String(rows[0].last).padStart(4, '0')}`;
};

const present = (invoice) => invoice.toJSON();

// @desc    Tax invoice for an order: the existing one, or issued now when the
//          order is eligible and seller details are configured (issues #90,
//          #91, #93). Idempotent: one invoice per order, forever.
// @route   GET /api/orders/:id/invoice
export const getOrderInvoice = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }, { model: User, as: 'user', attributes: ['name', 'companyName'] }]
    });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (req.user.role !== 'admin' && order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to view this invoice' });
    }

    const existing = await Invoice.findOne({ where: { orderId: order.id } });
    if (existing) return res.json(present(existing));

    if (order.paymentStatus !== 'Paid' || order.status === 'Cancelled') {
      return res.status(409).json({ code: 'not_eligible', message: 'An invoice is issued once the order is fully paid.' });
    }
    if ((order.items || []).some((i) => i.price === null)) {
      return res.status(409).json({ code: 'not_eligible', message: 'An invoice is issued once every item is priced.' });
    }
    const seller = await getSetting('seller');
    const problem = sellerProblem(seller);
    if (problem) {
      return res.status(409).json({ code: 'seller_not_configured', message: 'Invoicing is not set up yet.' });
    }

    const hsnRows = await ProductTax.findAll({ where: { productId: order.items.map((i) => i.productId).filter(Boolean) } });
    const hsnByProduct = Object.fromEntries(hsnRows.map((r) => [r.productId, r.hsnCode]));

    let invoice;
    try {
      invoice = await sequelize.transaction(async (transaction) => {
        const number = await nextDocumentNumber('INV', seller.invoicePrefix, transaction);
        const tax = round2(order.gstAmount || 0);
        const taxable = round2(order.total - tax);
        const addr = order.shippingAddress || {};
        return Invoice.create({
          orderId: order.id,
          number,
          seller: { legalName: seller.legalName, gstin: seller.gstin, address: seller.address, stateCode: seller.stateCode },
          buyer: {
            name: addr.name || order.user?.name || '',
            company: order.user?.companyName || null,
            gstin: order.gstNumber || null,
            address: addr.address || '',
            city: addr.city || '',
            pincode: addr.pincode || '',
            stateCode: buyerStateCode(order)
          },
          lines: order.items.map((i) => ({
            name: i.nameEn, hsn: hsnByProduct[i.productId] || null, qty: i.qty, rate: i.price, amount: round2(i.price * i.qty)
          })),
          tax: {
            taxableValue: taxable,
            rate: tax > 0 && taxable > 0 ? round2((tax / taxable) * 100) : 0,
            ...splitTax({ sellerState: seller.stateCode, buyerState: buyerStateCode(order), taxAmount: tax }),
            total: round2(order.total)
          }
        }, { transaction });
      });
    } catch (err) {
      // Lost a race with another request issuing the same order's invoice.
      if (err.name === 'SequelizeUniqueConstraintError') {
        const winner = await Invoice.findOne({ where: { orderId: order.id } });
        if (winner) return res.json(present(winner));
      }
      throw err;
    }
    res.status(201).json(present(invoice));
  } catch (error) {
    console.error('Error issuing invoice:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
