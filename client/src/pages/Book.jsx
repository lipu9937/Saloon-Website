import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { api, fmtDateTime, money, time12, todayStr } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useLoad } from '../hooks.js';
import { Field, Loading, Notice } from '../components.jsx';

// crypto.randomUUID only exists on https/localhost; fall back when the site is opened by IP address.
const uuid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function Book() {
  const { user } = useAuth();
  const loc = useLocation();
  const [params] = useSearchParams();
  const { data: services, error, loading } = useLoad(() => api('/public/services'));
  const [serviceId, setServiceId] = useState(params.get('service') || '');
  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(todayStr(1));
  const [slots, setSlots] = useState(null);
  const [slot, setSlot] = useState(null);
  const [msg, setMsg] = useState({ kind: 'error', text: '' });
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState({ fromTime: '10:00', toTime: '18:00' });
  const key = useRef(uuid());

  const service = services?.find((s) => s._id === serviceId);

  useEffect(() => {
    setSlot(null); setSlots(null);
    if (!serviceId || !date) return;
    api(`/public/availability?serviceId=${serviceId}&date=${date}${staffId ? `&staffId=${staffId}` : ''}`)
      .then((r) => setSlots(r.slots)).catch((e) => setMsg({ kind: 'error', text: e.message }));
  }, [serviceId, staffId, date]);

  const pick = (s) => { setSlot(s); key.current = uuid(); setMsg({ kind: 'error', text: '' }); };

  const confirm = async () => {
    setBusy(true); setMsg({ kind: 'error', text: '' });
    try {
      const a = await api('/customer/appointments', { method: 'POST', body: { serviceId, staffId: staffId || undefined, startAt: slot.startAt, idempotencyKey: key.current } });
      setDone(a);
    } catch (e) {
      setMsg({ kind: 'error', text: e.message });
      api(`/public/availability?serviceId=${serviceId}&date=${date}${staffId ? `&staffId=${staffId}` : ''}`).then((r) => { setSlots(r.slots); setSlot(null); });
    } finally { setBusy(false); }
  };

  const joinWaitlist = async () => {
    setBusy(true);
    try {
      await api('/customer/waitlist', { method: 'POST', body: { serviceId, date, staffId: staffId || undefined, ...wait } });
      setMsg({ kind: 'success', text: 'You are on the waitlist. If a matching time opens up, we will message you a link to claim it.' });
    } catch (e) { setMsg({ kind: 'error', text: e.message }); } finally { setBusy(false); }
  };

  if (done) {
    return (
      <section className="page narrow">
        <h1>You are booked</h1>
        <p className="lede">{done.serviceName} on {fmtDateTime(done.startAt)}.</p>
        <p className="muted">We have sent a confirmation. You can cancel or reschedule from your appointments page.</p>
        <Link to="/my-appointments" className="btn">View my appointments</Link>
      </section>
    );
  }

  const isCustomer = user?.role === 'customer';
  return (
    <section className="page narrow">
      <h1>Book an appointment</h1>
      <Loading error={error} loading={loading}>
        <div className="form">
          <Field label="Service">
            <select value={serviceId} onChange={(e) => { setServiceId(e.target.value); setStaffId(''); }}>
              <option value="">Choose a service</option>
              {services?.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.durationMinutes} min, {money(s.price)})</option>)}
            </select>
          </Field>
          {service && (
            <div className="row">
              <Field label="Date"><input type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Staff member">
                <select value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                  <option value="">No preference</option>
                  {service.staff.map((t) => <option key={t._id} value={t._id}>{t.displayName}</option>)}
                </select>
              </Field>
            </div>
          )}

          {service && slots && slots.length > 0 && (
            <fieldset className="slots">
              <legend>Available times</legend>
              {slots.map((s) => (
                <button key={s.startAt} type="button" className={`slot ${slot?.startAt === s.startAt ? 'on' : ''}`} onClick={() => pick(s)} aria-pressed={slot?.startAt === s.startAt}>{time12(s.time)}</button>
              ))}
            </fieldset>
          )}

          {service && slots && slots.length === 0 && (
            <div className="panel">
              <p><strong>Nothing available on this date.</strong> Try another day, or join the waitlist and we will message you if a time opens up.</p>
              {isCustomer ? (
                <>
                  <div className="row">
                    <Field label="From"><input type="time" value={wait.fromTime} onChange={(e) => setWait({ ...wait, fromTime: e.target.value })} /></Field>
                    <Field label="Until"><input type="time" value={wait.toTime} onChange={(e) => setWait({ ...wait, toTime: e.target.value })} /></Field>
                  </div>
                  <button className="btn secondary" disabled={busy} onClick={joinWaitlist}>Join the waitlist</button>
                </>
              ) : <p className="muted"><Link to="/login" state={{ from: loc.pathname + loc.search }}>Sign in</Link> to join the waitlist.</p>}
            </div>
          )}

          <Notice kind={msg.kind}>{msg.text}</Notice>

          {slot && (
            <div className="panel">
              <p>{service.name} with {staffId ? service.staff.find((t) => t._id === staffId)?.displayName : 'the first available team member'}, {fmtDateTime(slot.startAt)}. {money(service.price)}, paid at the salon.</p>
              {isCustomer ? <button className="btn" disabled={busy} onClick={confirm}>{busy ? 'Booking…' : 'Confirm booking'}</button>
                : user ? <p className="muted">You are signed in with a staff account. Use the admin dashboard to book for customers.</p>
                : <p><Link className="btn" to="/login" state={{ from: loc.pathname + loc.search }}>Sign in to confirm</Link> <Link to="/register" state={{ from: loc.pathname + loc.search }}>Create an account</Link></p>}
            </div>
          )}
        </div>
      </Loading>
    </section>
  );
}
