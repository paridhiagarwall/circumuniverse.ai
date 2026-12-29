export function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <path className="mark-top" d="M16 2 29 9 16 16 3 9z" />
      <path className="mark-right" d="M16 16 29 9v14l-13 7z" />
      <path className="mark-left" d="M16 16 3 9v14l13 7z" />
    </svg>
  );
}
export function Brand({ onClick }) {
  return (
    <button type="button" className="brand" onClick={onClick}>
      <Mark />
      <span className="label">CircumUniverse</span>
    </button>
  );
}
