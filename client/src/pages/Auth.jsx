import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Field, Notice } from '../components.jsx';

export function AuthPage({ mode }) {
  const { login, register } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', marketingConsent: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isReg = mode === 'register';
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const u = isReg ? await register(f) : await login(f.email, f.password);
      nav(loc.state?.from || (u.role === 'customer' ? '/my-appointments' : '/admin'), { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <section className="page narrow">
      <h1>{isReg ? 'Create your account' : 'Sign in'}</h1>
      <form onSubmit={submit} className="form">
        <Notice>{error}</Notice>
        {isReg && <Field label="Full name"><input required value={f.name} onChange={set('name')} autoComplete="name" /></Field>}
        <Field label="Email"><input required type="email" value={f.email} onChange={set('email')} autoComplete="email" /></Field>
        {isReg && <Field label="Mobile number" hint="Include the country code, for example +91 98765 43210"><input required value={f.phone} onChange={set('phone')} autoComplete="tel" /></Field>}
        <Field label="Password" hint={isReg ? 'At least 8 characters' : undefined}><input required type="password" minLength={isReg ? 8 : 1} value={f.password} onChange={set('password')} autoComplete={isReg ? 'new-password' : 'current-password'} /></Field>
        {isReg && (
          <label className="check"><input type="checkbox" checked={f.marketingConsent} onChange={set('marketingConsent')} />
            <span>Send me offers and reminders to come back. You can turn this off any time. Booking confirmations are always sent.</span></label>
        )}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : isReg ? 'Create account' : 'Sign in'}</button>
      </form>
      <p className="muted">{isReg ? <>Already registered? <Link to="/login" state={loc.state}>Sign in</Link></> : <>New here? <Link to="/register" state={loc.state}>Create an account</Link></>}</p>
    </section>
  );
}
