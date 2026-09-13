// Reusable line-art watermark representing the business itself — auto parts
// (gear + wrench) and lubricants (oil drum) — in the same minimal monoline
// style as the lucide icons used everywhere else in the app. Decorative
// only: meant to sit in genuinely empty whitespace (a branding panel, an
// empty-state background), never as a functional icon.
export default function BrandMotif({ className = '', strokeWidth = 3 }) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Gear — auto parts */}
      <circle cx="62" cy="58" r="30" />
      <circle cx="62" cy="58" r="10" />
      <line x1="92" y1="58" x2="102" y2="58" />
      <line x1="83.2" y1="79.2" x2="90.3" y2="86.3" />
      <line x1="62" y1="88" x2="62" y2="98" />
      <line x1="40.8" y1="79.2" x2="33.7" y2="86.3" />
      <line x1="32" y1="58" x2="22" y2="58" />
      <line x1="40.8" y1="36.8" x2="33.7" y2="29.7" />
      <line x1="62" y1="28" x2="62" y2="18" />
      <line x1="83.2" y1="36.8" x2="90.3" y2="29.7" />

      {/* Wrench — service/tools */}
      <circle cx="100" cy="150" r="12" />
      <circle cx="170" cy="90" r="12" />
      <line x1="100" y1="150" x2="170" y2="90" />

      {/* Drum — lubricants */}
      <rect x="150" y="150" width="55" height="65" rx="8" />
      <line x1="150" y1="178" x2="205" y2="178" />
      <path d="M 165 150 Q 177.5 125 190 150" />
      <line x1="205" y1="160" x2="218" y2="150" />
    </svg>
  );
}
