import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fmtDateTime, money } from '../api.js';
import { useLoad } from '../hooks.js';
import { Loading, Notice } from '../components.jsx';

export default function Claim() {
  const { token } = useParams();
  const { data, error, loading } = useLoad(() => api(`/customer/waitlist/offer/${token}`), [token]);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const claim = async () => {
    try { await api(`/customer/waitlist/claim/${token}`, { method: 'POST' }); setDone(true); } catch (e) { setErr(e.message); }
  };

  return (
    <section className="page narrow">
      <h1>A time opened up</h1>
      <Loading error={error} loading={loading}>
        {done ? (
          <><p className="lede">The appointment is yours. A confirmation is on its way.</p><Link className="btn" to="/my-appointments">View my appointments</Link></>
        ) : data && (
          <>
            <p className="lede">{data.service.name}, {fmtDateTime(data.startAt)}. {money(data.service.price)}.</p>
            <p className="muted">This offer is held for you until {fmtDateTime(data.expiresAt)}.</p>
            <Notice>{err}</Notice>
            <button className="btn" onClick={claim}>Book this time</button>
          </>
        )}
      </Loading>
    </section>
  );
}
