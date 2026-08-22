export default function Input({ label, type = 'text', value, onChange, placeholder, required = false, multiline = false, disabled = false, endAdornment }) {
  const baseStyle = {
    width: '100%',
    padding: '12px 16px',
    paddingRight: endAdornment ? '44px' : '16px',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--border-color)',
    fontSize: '1rem',
    backgroundColor: disabled ? 'var(--border-subtle, #f3f4f6)' : 'var(--surface-color)',
    color: disabled ? 'var(--text-muted)' : undefined,
    cursor: disabled ? 'not-allowed' : undefined,
    outline: 'none',
    transition: 'border-color 0.2s',
  };

  return (
    <div style={{ marginBottom: '16px' }}>
      {label && (
        <label style={{
          display: 'block',
          marginBottom: '8px',
          fontWeight: '600',
          color: 'var(--text-main)',
          fontSize: '0.9rem'
        }}>
          {label} {required && <span style={{ color: 'var(--danger-color)' }}>*</span>}
        </label>
      )}

      {multiline ? (
        <textarea
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          rows={4}
          style={{ ...baseStyle, resize: 'vertical' }}
        />
      ) : (
        <div style={{ position: 'relative' }}>
          <input
            type={type}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            style={baseStyle}
          />
          {endAdornment && (
            <div style={{ position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)' }}>
              {endAdornment}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
