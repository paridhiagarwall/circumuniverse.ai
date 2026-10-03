import PDFDocument from 'pdfkit';

// Standard PDF fonts only cover Latin-1, so amounts use "Rs." (the rupee sign
// would print as a wrong glyph) and only English item names are printed.
const inr = (n) => `Rs. ${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });

// Renders an issued Invoice snapshot (never live order data), so the PDF can
// never differ from the stored tax document.
export const renderInvoicePdf = (invoice, { compress = true } = {}) => {
  const doc = new PDFDocument({ size: 'A4', margin: 48, compress, info: { Title: `Tax Invoice ${invoice.number}`, Author: invoice.seller.legalName } });
  const { seller, buyer, lines, tax } = invoice;
  const right = doc.page.width - doc.page.margins.right;
  const left = doc.page.margins.left;

  doc.font('Helvetica-Bold').fontSize(20).text('TAX INVOICE', left, 48);
  doc.font('Helvetica').fontSize(10).fillColor('#444')
    .text(`Invoice No: ${invoice.number}`, left, 52, { align: 'right', width: right - left })
    .text(`Date: ${formatDate(invoice.issuedAt)}`, { align: 'right', width: right - left });

  doc.moveDown(2).fillColor('#000');
  const top = doc.y;
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#777').text('SOLD BY', left, top);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#000').text(seller.legalName, left, top + 14, { width: 240 });
  doc.font('Helvetica').fontSize(10).text(seller.address, { width: 240 }).text(`GSTIN: ${seller.gstin}`, { width: 240 });
  const sellerBottom = doc.y;

  doc.font('Helvetica-Bold').fontSize(9).fillColor('#777').text('BILL TO', 320, top);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#000').text(buyer.name || '-', 320, top + 14, { width: right - 320 });
  doc.font('Helvetica').fontSize(10);
  if (buyer.company) doc.text(buyer.company, 320, doc.y, { width: right - 320 });
  doc.text([buyer.address, buyer.city, buyer.pincode].filter(Boolean).join(', '), 320, doc.y, { width: right - 320 });
  if (buyer.gstin) doc.text(`GSTIN: ${buyer.gstin}`, 320, doc.y, { width: right - 320 });

  let y = Math.max(sellerBottom, doc.y) + 24;
  const cols = { desc: left, hsn: 290, qty: 350, rate: 400, amount: 480 };
  const header = () => {
    doc.rect(left, y, right - left, 20).fill('#f1f1f1');
    doc.fillColor('#333').font('Helvetica-Bold').fontSize(9);
    doc.text('Description', cols.desc + 6, y + 6).text('HSN', cols.hsn, y + 6).text('Qty', cols.qty, y + 6)
      .text('Rate', cols.rate, y + 6, { width: 70, align: 'right' }).text('Amount', cols.amount, y + 6, { width: right - cols.amount, align: 'right' });
    y += 26;
  };
  header();
  doc.font('Helvetica').fontSize(10).fillColor('#000');
  for (const line of lines) {
    const nameHeight = doc.heightOfString(line.name || '', { width: 270 });
    if (y + nameHeight > doc.page.height - 160) { doc.addPage(); y = doc.page.margins.top; header(); doc.font('Helvetica').fontSize(10).fillColor('#000'); }
    doc.text(line.name || '', cols.desc + 6, y, { width: 270 });
    doc.text(line.hsn || '-', cols.hsn, y).text(String(line.qty), cols.qty, y)
      .text(inr(line.rate), cols.rate - 10, y, { width: 80, align: 'right' }).text(inr(line.amount), cols.amount, y, { width: right - cols.amount, align: 'right' });
    y += Math.max(nameHeight, 14) + 8;
  }

  if (y > doc.page.height - 190) { doc.addPage(); y = doc.page.margins.top; }
  y += 8;
  doc.moveTo(left, y).lineTo(right, y).strokeColor('#ccc').stroke();
  y += 10;
  const row = (label, value, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10).fillColor('#000');
    doc.text(label, 330, y, { width: 120 }).text(value, 450, y, { width: right - 450, align: 'right' });
    y += bold ? 20 : 16;
  };
  row('Taxable value', inr(tax.taxableValue));
  if (tax.supply === 'intra') {
    row(`CGST @ ${tax.rate / 2}%`, inr(tax.cgst));
    row(`SGST @ ${tax.rate / 2}%`, inr(tax.sgst));
  } else if (tax.supply === 'inter') {
    row(`IGST @ ${tax.rate}%`, inr(tax.igst));
  }
  y += 4;
  row('Total', inr(tax.total), true);

  doc.font('Helvetica').fontSize(8).fillColor('#777')
    .text('This is a computer-generated invoice.', left, doc.page.height - 70, { align: 'center', width: right - left });
  doc.end();
  return doc;
};
