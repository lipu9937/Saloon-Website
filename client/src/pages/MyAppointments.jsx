import { useState } from 'react';
import { api, fmtDateTime, time12, todayStr } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useLoad } from '../hooks.js';
import { Field, Loading, Notice, Status } from '../components.jsx';

function Reschedule({ appt, onDone }) {
  const [date, setDate] = useState(todayStr(1));
  const [slots, setSlots] = useState(null);
  const [err, setErr] = useState('');
  const look = async (d) => {
    setDate(d); setErr('');
    try { setSlots((await api(`/public/availability?serviceId=${appt.serviceId}&date=${d}`)).slots); } catch (e) { setErr(e.message); }
  };
  const move = async (s) => {
    try { await api(`/customer/appointments/${appt._id}/reschedule`, { method: 'PATCH', body: { startAt: s.startAt } }); onDone(); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="panel">
      <Field label="New date"><input type="date" min={todayStr()} value={date} onChange={(e) => look(e.target.value)} onFocus={() => !slots && look(date)} /></Field>
      <Notice>{err}</Notice>
      {slots && (slots.length ? <div className="slots">{slots.map((s) => <button key={s.startAt} className="slot" onClick={() => move(s)}>{time12(s.time)}</button>)}</div> : <p className="muted">No times on that date.</p>)}
    </div>
  );
}

export default function MyAppointments() {
  const { user } = useAuth();
  const appts = useLoad(() => api('/customer/appointments'));
  const wl = useLoad(() => api('/customer/waitlist'));
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(null);
  const [prefs, setPrefs] = useState({ channel: user.communication?.channel || 'sms', marketing: !!user.consents?.marketing });
  const [saved, setSaved] = useState('');

  const act = async (fn) => { setMsg(''); try { await fn(); setOpen(null); appts.reload(); wl.reload(); } catch (e) { setMsg(e.message); } };
  const now = Date.now();
  const list = appts.data || [];
  const upcoming = list.filter((a) => ['pending', 'confirmed'].includes(a.status) && new Date(a.startAt) > now).reverse();
  const past = list.filter((a) => !upcoming.includes(a));

  const savePrefs = async () => {
    try { await api('/customer/communication-preferences', { method: 'PATCH', body: prefs }); setSaved('Preferences saved'); } catch (e) { setSaved(e.message); }
  };

  return (
    <section className="page narrow">
      <h1>My appointments</h1>
      <Notice>{msg}</Notice>
      <Loading error={appts.error} loading={appts.loading}>
        <h2>Upcoming</h2>
        {upcoming.length === 0 && <p className="muted">You have nothing booked. <a href="/book">Book an appointment</a>.</p>}
        {upcoming.map((a) => (
          <div key={a._id} className="card">
            <div className="between"><strong>{a.serviceName}</strong><Status value={a.status} /></div>
            <p>{fmtDateTime(a.startAt)}{a.staffId?.displayName ? ` with ${a.staffId.displayName}` : ''}</p>
            <div className="actions">
              <button className="btn secondary" onClick={() => setOpen(open === a._id ? null : a._id)}>Reschedule</button>
              <button className="btn danger" onClick={() => window.confirm('Cancel this appointment?') && act(() => api(`/customer/appointments/${a._id}/cancel`, { method: 'PATCH' }))}>Cancel</button>
            </div>
            {open === a._id && <Reschedule appt={a} onDone={() => act(async () => {})} />}
          </div>
        ))}
        {past.length > 0 && <><h2>Past</h2>{past.map((a) => <div key={a._id} className="card muted-card"><div className="between"><span>{a.serviceName}, {fmtDateTime(a.startAt)}</span><Status value={a.status} /></div></div>)}</>}
      </Loading>

      {wl.data?.length > 0 && (
        <>
          <h2>Waitlist</h2>
          {wl.data.map((e) => (
            <div key={e._id} className="card">
              <div className="between"><span>{e.serviceId?.name}, {e.date}, {e.fromTime} to {e.toTime}</span><Status value={e.status} /></div>
              <button className="btn secondary" onClick={() => act(() => api(`/customer/waitlist/${e._id}`, { method: 'DELETE' }))}>Leave waitlist</button>
            </div>
          ))}
        </>
      )}

      <h2>Messages</h2>
      <div className="form">
        <Field label="Send messages by">
          <select value={prefs.channel} onChange={(e) => setPrefs({ ...prefs, channel: e.target.value })}>
            <option value="sms">SMS</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option>
          </select>
        </Field>
        <label className="check"><input type="checkbox" checked={prefs.marketing} onChange={(e) => setPrefs({ ...prefs, marketing: e.target.checked })} /><span>Send me offers and reminders to come back</span></label>
        <div><button className="btn secondary" onClick={savePrefs}>Save preferences</button> <span className="muted">{saved}</span></div>
      </div>
    </section>
  );
}
