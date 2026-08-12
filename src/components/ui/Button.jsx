export default function Button({ 
  children, 
  variant = 'primary', 
  fullWidth = false, 
  onClick, 
  disabled,
  style = {},
  size = 'md', // sm, md, lg
  icon: Icon
}) {
  const getBackgroundColor = () => {
    if (disabled) return 'var(--border-color)';
    switch (variant) {
      case 'primary': return 'var(--primary-color)';
      case 'secondary': return 'var(--secondary-color)';
      case 'outline': return 'transparent';
      case 'danger': return 'var(--danger-color)';
      case 'ghost': return 'transparent';
      default: return 'var(--primary-color)';
    }
  };

  const getTextColor = () => {
    if (disabled) return 'var(--text-muted)';
    switch (variant) {
      case 'outline': return 'var(--primary-color)';
      case 'ghost': return 'var(--primary-color)';
      default: return 'white';
    }
  };

  const getBorder = () => {
    if (variant === 'outline') return '2px solid var(--primary-color)';
    return 'none';
  };

  const getPadding = () => {
    switch (size) {
      case 'lg': return '16px 24px';
      case 'sm': return '8px 16px';
      default: return '12px 20px';
    }
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        backgroundColor: getBackgroundColor(),
        color: getTextColor(),
        border: getBorder(),
        padding: getPadding(),
        borderRadius: 'var(--radius-md)',
        fontWeight: 'bold',
        fontSize: size === 'lg' ? '1.125rem' : '1rem',
        width: fullWidth ? '100%' : 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        transition: 'all 0.2s ease',
        opacity: disabled ? 0.7 : 1,
        boxShadow: variant === 'primary' || variant === 'secondary' ? 'var(--shadow-sm)' : 'none',
        ...style
      }}
    >
      {Icon && <Icon size={20} />}
      {children}
    </button>
  );
}
