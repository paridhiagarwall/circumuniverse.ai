import { useNavigate } from 'react-router-dom';
import {
  Search, PlusCircle, ClipboardList, FileCheck2, Truck, MessageSquareText,
  PhoneCall, MessageCircle, ArrowLeft, PackageCheck, FileText, HelpCircle, MapPin
} from 'lucide-react';
import { useLang } from '../lib/i18n';

// Every route, status label, and payment method referenced below is verified
// against the live app (src/App.jsx routes; backend/models/Order.js and
// Quotation.js status vocab; the quotation flow in orderController.js /
// quotationController.js; the payment options and phone/WhatsApp numbers in
// src/pages/Help.jsx; the Edit Profile fields in src/pages/AccountSettings.jsx).
// Nothing here describes a step or status that doesn't exist in the code —
// if the app changes, this page needs to change with it.

const steps = [
  { icon: Search, title: 'Browse', body: 'Search from Home, or open a category from Home or the Catalogue page.' },
  { icon: PlusCircle, title: 'Add to Requirement', body: 'Add products to your requirement cart from their card or product page.' },
  { icon: ClipboardList, title: 'Review', body: 'Check items and quantities in your cart — tap the Cart icon in the header, or use "View Cart" after adding a product.' },
  { icon: FileCheck2, title: 'Confirm', body: 'At Checkout, choose Order Now or Schedule for Later, fill delivery details, and place the order.' },
  { icon: Truck, title: 'Track', body: 'Follow your order in My Orders — each order has a real-time tracking timeline.' },
];

// Matches the two order-type options offered at Checkout.jsx (chosen there,
// not before — the requirement cart is one combined list). Payment amount is
// a direct, non-optional consequence of the order type, not a separate pick.
const paymentMethods = [
  { label: 'Order Now — Full Payment', desc: 'Pay 100% of the order total now via Razorpay (UPI/cards/netbanking). Dispatched immediately.' },
  { label: 'Schedule for Later — Advance Payment', desc: 'Pick a dispatch date (the day we ship your order, not necessarily your delivery date). Pay a mandatory 20% advance now; pay the remaining 80% any time before the dispatch date — your order won\'t be dispatched until it\'s fully paid.' },
];

const orderStatuses = [
  { label: 'Pending', desc: 'Order placed, not yet taken up for processing.' },
  { label: 'Processing', desc: 'Being prepared for dispatch.' },
  { label: 'Dispatched', desc: 'On its way to you.' },
  { label: 'Delivered', desc: 'Order has been delivered.' },
  { label: 'Cancelled', desc: 'Order was cancelled.' },
  { label: 'Failed', desc: 'Order could not be completed.' },
];

const paymentStatuses = [
  { label: 'Payment Due', desc: 'Priced and ready — payment has not been made yet.' },
  { label: 'Paid', desc: 'Fully paid.' },
  { label: 'Advance Paid', desc: 'Scheduled order only: the 20% advance is paid; the remaining 80% is still due before the dispatch date, or the order stays held and won\'t dispatch.' },
  { label: 'Pending Quotation', desc: "Contains a custom item that isn't priced yet — payment opens once you accept a quotation." },
  { label: 'Refunded', desc: 'A cancelled order\'s advance was refunded by an admin, case-by-case.' },
];

const quotationStatuses = [
  { label: 'Provided', desc: 'Our team has sent a price for your custom requirement.' },
  { label: 'Accepted', desc: 'You accepted it — the order moves to Payment Due.' },
  { label: 'Rejected', desc: "You declined it — our team can send a revised quotation." },
  { label: 'Expired', desc: 'The quotation was not responded to in time.' },
  { label: 'Superseded', desc: 'Replaced by a newer quotation for the same requirement.' },
];

// Matches the Edit Profile form in src/pages/AccountSettings.jsx field-for-field.
const profileFields = [
  { label: 'Full Name', desc: 'Up to 100 letters.' },
  { label: 'Email', desc: 'Required — used for order updates.' },
  { label: 'Full Address', desc: 'Your house number, street, and any landmark.' },
  { label: 'PIN Code', desc: "Just type your 6-digit PIN — your country, state, and district fill in by themselves. If your city isn't picked automatically, choose it from the list." },
  { label: 'Village / Locality', desc: 'Add this too, so your delivery reaches the right place.' },
];

function Section({ icon: Icon, title, children }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 mb-5">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-lg bg-primary-tint flex items-center justify-center text-primary shrink-0">
          <Icon size={18} strokeWidth={2.25} />
        </div>
        <h2 className="text-base md:text-lg font-bold text-slate-900 m-0">
          {title}
        </h2>
      </div>
      {children}
    </div>
  );
}

function StatusTable({ rows }) {
  const { t } = useLang();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={i !== rows.length - 1 ? 'border-b border-slate-100' : ''}>
              <td className="py-2.5 pr-4 font-bold text-slate-800 whitespace-nowrap align-top">
                {t(r.label)}
              </td>
              <td className="py-2.5 text-slate-500 align-top">
                {t(r.desc)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function UserGuide() {
  const { t } = useLang();
  const navigate = useNavigate();

  return (
    <div className="animate-in pb-16 max-w-3xl mx-auto">
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-primary mb-4 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> {t('Back to Home')}
      </button>

      <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2">
        {t('User Guide')}
      </h1>
      <p className="text-slate-500 mb-8">
        {t('Everything you need to know about ordering, your profile & address, custom requirements, and tracking on CircumUniverse.')}
      </p>

      <Section icon={PackageCheck} title={t('Placing an Order')}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={i} className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-primary shrink-0">
                  <Icon size={15} strokeWidth={2.25} />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900">{i + 1}. {t(s.title)}</div>
                  <div className="text-xs text-slate-500">{t(s.body)}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-slate-800 mb-2">
            {t('Payment Options')}
          </h3>
          <div className="space-y-2">
            {paymentMethods.map((p, i) => (
              <div key={i} className="text-sm">
                <span className="font-bold text-slate-800">{t(p.label)}</span>
                <span className="text-slate-500"> — {t(p.desc)}</span>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section icon={MapPin} title={t('Your Profile & Address')}>
        <p className="text-sm text-slate-500 mb-4">
          {t('Tap the account icon at the top and open "Edit Profile" — this is also where your delivery address lives.')}
        </p>
        <div className="space-y-2 mb-4">
          {profileFields.map((f, i) => (
            <div key={i} className="text-sm">
              <span className="font-bold text-slate-800">{t(f.label)}</span>
              <span className="text-slate-500"> — {t(f.desc)}</span>
            </div>
          ))}
        </div>
        <button onClick={() => navigate('/account')} className="text-sm font-bold text-primary hover:underline">
          {t('Go to Account Settings →')}
        </button>
      </Section>

      <Section icon={MessageSquareText} title={t('Submit Your Suggestion & Quotations')}>
        <p className="text-sm text-slate-500 mb-3">
          {t("Can't find something in the catalogue? Use \"Submit Your Suggestion\" to describe what you need and enter an estimated quantity.")}
        </p>
        <p className="text-sm text-slate-500 mb-4">
          {t("If the requirement isn't priced yet, the order is held as \"Pending Quotation\". Our team reviews it and sends a quotation. You can then accept it — the order moves to \"Payment Due\" so you can pay — or reject it, and our team can send a revised one.")}
        </p>
        <button
          onClick={() => navigate('/add-requirement')}
          className="text-sm font-bold text-primary hover:underline"
        >
          {t('Go to Submit Your Suggestion →')}
        </button>
      </Section>

      <Section icon={FileText} title={t('Order & Payment Status Guide')}>
        <h3 className="text-sm font-bold text-slate-800 mb-2">{t('Order Status')}</h3>
        <StatusTable rows={orderStatuses} />
        <h3 className="text-sm font-bold text-slate-800 mb-2 mt-5">{t('Payment Status')}</h3>
        <StatusTable rows={paymentStatuses} />
        <h3 className="text-sm font-bold text-slate-800 mb-2 mt-5">{t('Quotation Status')}</h3>
        <StatusTable rows={quotationStatuses} />
      </Section>

      <Section icon={Truck} title={t('Tracking & Invoices')}>
        <p className="text-sm text-slate-500">
          {t('Open "My Orders" to see every order you\'ve placed. Tap an order to see its tracking timeline and current status. Every order — paid or not — has a "View Invoice" button to see its bill.')}
        </p>
      </Section>

      <Section icon={HelpCircle} title={t('Need Help?')}>
        <p className="text-sm text-slate-500 mb-4">
          {t('The Help page has FAQs and delivery/returns info. Or reach us directly:')}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <a href="tel:+918875137569" className="flex items-center gap-3 border border-slate-200 rounded-xl p-3 hover:border-primary transition-colors">
            <PhoneCall className="h-5 w-5 text-slate-500 shrink-0" />
            <span className="text-sm font-semibold text-slate-800">+91 88751 37569</span>
          </a>
          <a href="https://wa.me/918875137569" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 border border-slate-200 rounded-xl p-3 hover:border-[#16A34A] transition-colors">
            <MessageCircle className="h-5 w-5 text-[#16A34A] shrink-0" />
            <span className="text-sm font-semibold text-slate-800">{t('WhatsApp')}</span>
          </a>
        </div>
        <button onClick={() => navigate('/help')} className="text-sm font-bold text-primary hover:underline">
          {t('Go to Help →')}
        </button>
      </Section>
    </div>
  );
}
