export default function Input({ id, label, type = 'text', value, onChange, onBlur, placeholder, required = false, multiline = false, disabled = false, endAdornment, maxLength, min, max, error, touched, note }) {
  const isError = touched && error;
  // The <label> had no htmlFor/id pairing at all — a screen reader (or a test's
  // getByLabel) had no way to associate it with its field. Every current caller
  // renders each label at most once within whatever section is mounted, so a
  // slug of the label text is a safe default id; pass `id` explicitly if that
  // ever stops being true for a given usage.
  const inputId = id || (label ? String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : undefined);
  const baseStyle = {
    width: '100%',
    padding: '12px 16px',
    paddingRight: endAdornment ? '44px' : '16px',
    borderRadius: 'var(--radius-md)',
    border: isError ? '1px solid var(--danger-color)' : '1px solid var(--border-color)',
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
        <label htmlFor={inputId} style={{
          display: 'block',
          marginBottom: '8px',
          fontWeight: '600',
          color: 'var(--text-main)',
          fontSize: '0.9rem'
        }}>
          {label} {required && <span style={{ color: 'var(--danger-color)' }}>*</span>}
          {note && <span style={{ marginLeft: '6px', fontWeight: '500', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{note}</span>}
        </label>
      )}

      {multiline ? (
        <textarea
          id={inputId}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          maxLength={maxLength}
          rows={4}
          style={{ ...baseStyle, resize: 'vertical' }}
        />
      ) : (
        <div style={{ position: 'relative' }}>
          <input
            id={inputId}
            type={type}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            maxLength={maxLength}
            min={min}
            max={max}
            style={baseStyle}
          />
          {endAdornment && (
            <div style={{ position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)' }}>
              {endAdornment}
            </div>
          )}
        </div>
      )}

      {(isError || maxLength) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: '500', color: 'var(--danger-color)' }}>{isError ? error : ''}</span>
          {maxLength && (
            <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: (value?.length || 0) === maxLength ? '#16a34a' : 'var(--text-muted)' }}>
              {value?.length || 0}/{maxLength}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
