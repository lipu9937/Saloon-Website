export const Notice = ({ kind = 'error', children }) => (children ? <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div> : null);

export const Field = ({ label, children, hint }) => (
  <label className="field">
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

export const Status = ({ value }) => <span className={`badge ${value}`}>{String(value).replace('_', ' ')}</span>;

export const Loading = ({ error, loading, children }) => {
  if (error) return <Notice>{error}</Notice>;
  if (loading) return <p className="muted">Loading…</p>;
  return children;
};
