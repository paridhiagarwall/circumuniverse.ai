export default function Button({
  children,
  variant = 'primary',
  fullWidth = false,
  onClick,
  disabled,
  style = {},
  size = 'md',
  type = 'button',
  icon: Icon
}) {
  const base = {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
    fontFamily: 'inherit', fontWeight: '700', cursor: disabled ? 'not-allowed' : 'pointer',
    border: 'none', transition: 'all 0.18s ease',
    width: fullWidth ? '100%' : 'auto',
    opacity: disabled ? 0.6 : 1,
    lineHeight: 1.2,
  };

  const sizes = {
    sm: { padding: '8px 16px', fontSize: '0.85rem', borderRadius: 'var(--radius-full)' },
    md: { padding: '12px 24px', fontSize: '0.95rem', borderRadius: 'var(--radius-full)' },
    lg: { padding: '16px 32px', fontSize: '1.05rem', borderRadius: 'var(--radius-full)' },
  };

  const variants = {
    primary: {
      backgroundColor: 'var(--primary-color)',
      color: 'white',
      boxShadow: '0 2px 8px rgba(26,26,46,0.25)',
    },
    accent: {
      background: 'var(--accent-gradient)',
      color: 'white',
      boxShadow: '0 4px 14px rgba(139, 92, 246, 0.3)',
    },
    outline: {
      backgroundColor: 'transparent',
      color: 'var(--primary-color)',
      border: '2px solid var(--primary-color)',
    },
    'outline-accent': {
      backgroundColor: 'transparent',
      color: 'var(--accent-color)',
      border: '2px solid var(--accent-color)',
    },
    ghost: {
      backgroundColor: 'transparent',
      color: 'var(--primary-color)',
    },
    danger: {
      backgroundColor: 'var(--danger-color)',
      color: 'white',
    },
    secondary: {
      backgroundColor: '#f3f4f6',
      color: 'var(--text-main)',
    }
  };

  const v = variants[variant] || variants.primary;
  const s = sizes[size] || sizes.md;

  const combinedStyle = { ...base, ...s, ...v, ...style };

  const hover = {
    primary: { backgroundColor: 'var(--primary-hover)' },
    accent: { backgroundColor: 'var(--accent-hover)' },
    outline: { backgroundColor: 'var(--primary-color)', color: 'white' },
    'outline-accent': { backgroundColor: 'var(--accent-light)' },
    ghost: { backgroundColor: '#f3f4f6' },
    secondary: { backgroundColor: '#e5e7eb' },
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={combinedStyle}
      onMouseOver={e => { if (!disabled && hover[variant]) Object.assign(e.currentTarget.style, hover[variant]); }}
      onMouseOut={e => { if (!disabled) Object.assign(e.currentTarget.style, v); }}
    >
      {Icon && <Icon size={size === 'lg' ? 20 : 17} />}
      {children}
    </button>
  );
}
