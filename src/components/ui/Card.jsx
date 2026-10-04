// Shared "bg-white rounded-xl border" wrapper — reused 20+ times across the
// app (Checkout, OrderDetails, RequirementCart, AddRequirement, MyOrders,
// ProductCatalogue, PopularProducts, ProductDetails, Auth) with the exact
// same styling regardless of what it wrapped — a form section, a single
// order line, a detail panel, all given the same visual weight. Variants
// let that weight actually mean something:
//   - "panel" (default): a real content section — the description block on
//     ProductDetails, a form section, a summary panel. Border + soft shadow.
//   - "subtle": a single item within a list (an order line, a cart row) —
//     lighter border, no shadow, so a list of them doesn't read as N
//     equally-important panels stacked on top of each other.
//   - "elevated": something meant to stand out from its surroundings — a
//     highlighted total, a call-to-action block. Stronger shadow.
import { cn } from '../../lib/utils';

const variantClasses = {
  panel: 'bg-white rounded-xl border border-slate-200 shadow-xs',
  subtle: 'bg-white rounded-xl border border-slate-100',
  elevated: 'bg-white rounded-xl border border-slate-200 shadow-md',
};

export default function Card({ variant = 'panel', className = '', children, ...props }) {
  // twMerge (via cn) so a conflicting utility in className — e.g. a custom
  // border color for one elevated panel — reliably wins over the variant's
  // own class, instead of an unpredictable CSS-source-order fight between
  // two same-specificity Tailwind utilities.
  return (
    <div className={cn(variantClasses[variant], className)} {...props}>
      {children}
    </div>
  );
}
