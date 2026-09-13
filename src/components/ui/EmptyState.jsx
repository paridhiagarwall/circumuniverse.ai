import BrandMotif from './BrandMotif';

// Shared "icon-in-circle / heading / subtext [/ actions]" block for empty
// states — MyOrders, ProductCatalogue, and RequirementCart (both its
// per-tab and whole-cart variants) each independently hand-rolled this same
// shape with inconsistent icon-circle sizing (w-16 vs w-20 vs w-24).
export default function EmptyState({
  icon: Icon, emoji, iconBgClass = 'bg-slate-50', iconColorClass = 'text-slate-300',
  size = 'md', title, titleAs: TitleTag = 'h3', subtitle, children, className = ''
}) {
  const boxSize = size === 'lg' ? 'w-24 h-24' : size === 'sm' ? 'w-16 h-16' : 'w-20 h-20';
  const iconSize = size === 'lg' ? 'w-12 h-12' : size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  const titleSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <div className={`relative flex flex-col items-center justify-center text-center px-4 overflow-hidden ${className}`}>
      {/* An empty state is, by definition, otherwise-empty whitespace — a
          faint brand watermark behind the icon fills it instead of leaving
          plain background around a small centered circle. */}
      <BrandMotif className="absolute -z-10 w-64 h-64 text-slate-900/[0.03] pointer-events-none" strokeWidth={2} />
      <div className={`${boxSize} ${iconBgClass} rounded-full flex items-center justify-center mb-4`}>
        {Icon && <Icon className={`${iconSize} ${iconColorClass}`} />}
        {emoji && <span className={size === 'sm' ? 'text-2xl' : 'text-3xl'}>{emoji}</span>}
      </div>
      {/* Defaults to h3 (a self-contained widget inside a page that already
          has its own h1/h2), but takes titleAs so a whole-page empty state
          (this IS the page's only heading) can stay h1/h2 instead of
          silently downgrading — same visual size either way, via size. */}
      <TitleTag className={`${titleSize} font-bold text-slate-900 mb-2`}>{title}</TitleTag>
      {subtitle && <p className="text-slate-500 mb-2 max-w-sm">{subtitle}</p>}
      {children}
    </div>
  );
}
