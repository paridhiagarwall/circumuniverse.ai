// Reusable line-art watermark representing the platform itself — stacked
// boxes (bulk, any physical product) and a handshake (any service,
// fulfilled) — in the same minimal monoline style as the lucide icons used
// everywhere else in the app. Decorative only: meant to sit in genuinely
// empty whitespace (a branding panel, an empty-state background), never as
// a functional icon.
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
      {/* Stacked boxes — bulk, any physical product */}
      <rect x="30" y="70" width="60" height="55" rx="6" />
      <rect x="60" y="40" width="60" height="55" rx="6" />
      <line x1="60" y1="55" x2="120" y2="55" />
      <line x1="30" y1="85" x2="90" y2="85" />

      {/* Handshake — any service, fulfilled */}
      <path d="M 140 150 L 165 130 Q 175 122 185 130 L 205 148" />
      <path d="M 205 148 L 190 165 Q 182 173 172 165 L 150 180" />
      <circle cx="150" cy="180" r="8" />
      <circle cx="205" cy="148" r="8" />
    </svg>
  );
}
