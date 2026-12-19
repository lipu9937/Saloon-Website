import { useState } from 'react';
import { api, dayStartIso, fmtTime, fmtDate, time12, todayStr } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useLoad } from '../../hooks.js';
import { Field, Loading, Notice, Status } from '../../components.jsx';

function NewBooking({ services, staff, onDone }) {
  const [f, setF] = useState({ name: '', phone: '', serviceId: '', staffId: '', date: todayStr() });
  const [slots, setSlots] = useState(null);
  const [err, setErr] = useState('');
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setSlots(null); };
  const find = async () => {
    setErr('');
    try { setSlots((await api(`/admin/availability?serviceId=${f.serviceId}&date=${f.date}${f.staffId ? `&staffId=${f.staffId}` : ''}`)).slots); } catch (e) { setErr(e.message); }
  };
  const book = async (s) => {
    try { await api('/admin/appointments', { method: 'POST', body: { name: f.name, phone: f.phone, serviceId: f.serviceId, staffId: f.staffId || undefined, startAt: s.startAt } }); onDone(); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="panel">
      <h3>New booking for a phone or walk-in customer</h3>
      <div className="row">
        <Field label="Customer name"><input value={f.name} onChange={set('name')} /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} placeholder="+91…" /></Field>
      </div>
      <div className="row">
        <Field label="Service"><select value={f.serviceId} onChange={set('serviceId')}><option value="">Choose</option>{services.filter((s) => s.isActive).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></Field>
        <Field label="Staff"><select value={f.staffId} onChange={set('staffId')}><option value="">No preference</option>{staff.filter((s) => s.isActive).map((s) => <option key={s._id} value={s._id}>{s.displayName}</option>)}</select></Field>
        <Field label="Date"><input type="date" value={f.date} onChange={set('date')} /></Field>
      </div>
      <button className="btn secondary" disabled={!f.serviceId || !f.name || !f.phone} onClick={find}>Show available times</button>
      <Notice>{err}</Notice>
      {slots && (slots.length ? <div className="slots">{slots.map((s) => <button key={s.startAt} className="slot" onClick={() => book(s)}>{time12(s.time)}</button>)}</div> : <p className="muted">No times available.</p>)}
    </div>
  );
}

export default function Appointments() {
  const { user } = useAuth();
  const manager = ['owner', 'manager'].includes(user.role);
  const [date, setDate] = useState(todayStr());
  const [days, setDays] = useState(1);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [msg, setMsg] = useState('');
  const list = useLoad(() => api(`/admin/appointments?from=${dayStartIso(date)}&to=${dayStartIso(date, days)}${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`), [date, days, status, q]);
  const lookups = useLoad(() => (manager ? Promise.all([api('/admin/services'), api('/admin/staff')]) : Promise.resolve([[], []])));

  const update = async (id, body) => {
    setMsg('');
    try { await api(`/admin/appointments/${id}/status`, { method: 'PATCH', body }); list.reload(); } catch (e) { setMsg(e.message); }
  };
  const cancel = (a) => { const reason = window.prompt('Reason for cancelling (optional)'); if (reason !== null) update(a._id, { status: 'cancelled', reason }); };

  return (
    <>
      <div className="between"><h1>Appointments</h1>{manager && <button className="btn" onClick={() => setShowNew(!showNew)}>New booking</button>}</div>
      {showNew && lookups.data && <NewBooking services={lookups.data[0]} staff={lookups.data[1]} onDone={() => { setShowNew(false); list.reload(); }} />}
      <div className="filters">
        <Field label="From date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Range"><select value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={1}>Day</option><option value={7}>Week</option><option value={31}>Month</option></select></Field>
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{['confirmed', 'completed', 'cancelled', 'no_show'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select></Field>
        <Field label="Search"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or service" /></Field>
      </div>
      <Notice>{msg}</Notice>
      <Loading error={list.error} loading={list.loading}>
        {list.data?.length === 0 ? <p className="muted">No appointments in this range.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>When</th><th>Customer</th><th>Service</th><th>Staff</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{list.data?.map((a) => (
              <tr key={a._id}>
                <td>{fmtDate(a.startAt)}<br />{fmtTime(a.startAt)}</td>
                <td>{a.customerId?.name}<br /><span className="muted">{a.customerId?.phone}</span></td>
                <td>{a.serviceName}</td><td>{a.staffId?.displayName}</td>
                <td><Status value={a.status} />{a.checkedInAt && <><br /><span className="muted">checked in</span></>}</td>
                <td className="actions">
                  {a.status === 'confirmed' && <>
                    {!a.checkedInAt && <button className="btn small secondary" onClick={() => update(a._id, { checkedIn: true })}>Check in</button>}
                    <button className="btn small" onClick={() => update(a._id, { status: 'completed' })}>Complete</button>
                    <button className="btn small secondary" onClick={() => update(a._id, { status: 'no_show' })}>No-show</button>
                    {manager && <button className="btn small danger" onClick={() => cancel(a)}>Cancel</button>}
                  </>}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Loading>
    </>
  );
}
