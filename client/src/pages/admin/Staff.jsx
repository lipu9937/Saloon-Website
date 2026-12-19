import { useState } from 'react';
import { api } from '../../api.js';
import { useLoad } from '../../hooks.js';
import { Field, Loading, Notice } from '../../components.jsx';

const blank = { displayName: '', title: '', serviceIds: [], leaveDates: [], breaks: [], workingHours: [], isActive: true };

export default function Staff() {
  const staff = useLoad(() => api('/admin/staff'));
  const services = useLoad(() => api('/admin/services'));
  const [form, setForm] = useState(null);
  const [leave, setLeave] = useState('');
  const [brk, setBrk] = useState({ start: '', end: '' });
  const [err, setErr] = useState('');

  const edit = (s) => { setForm({ ...s }); setLeave((s.leaveDates || []).join(', ')); setBrk({ start: s.breaks?.[0]?.start || '', end: s.breaks?.[0]?.end || '' }); };
  const toggleSvc = (id) => setForm({ ...form, serviceIds: form.serviceIds.includes(id) ? form.serviceIds.filter((x) => x !== id) : [...form.serviceIds, id] });

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = {
      displayName: form.displayName, title: form.title || '', serviceIds: form.serviceIds, isActive: form.isActive, workingHours: form.workingHours || [],
      leaveDates: leave.split(',').map((x) => x.trim()).filter(Boolean),
      breaks: brk.start && brk.end ? [brk] : [],
    };
    try { await api(form._id ? `/admin/staff/${form._id}` : '/admin/staff', { method: form._id ? 'PUT' : 'POST', body }); setForm(null); staff.reload(); } catch (x) { setErr(x.message); }
  };
  const remove = async (s) => {
    if (!window.confirm(`Remove ${s.displayName}? Staff with bookings are deactivated instead.`)) return;
    try { await api(`/admin/staff/${s._id}`, { method: 'DELETE' }); staff.reload(); } catch (x) { setErr(x.message); }
  };

  return (
    <>
      <div className="between"><h1>Staff</h1><button className="btn" onClick={() => { setForm({ ...blank }); setLeave(''); setBrk({ start: '', end: '' }); }}>Add a staff member</button></div>
      <Notice>{err}</Notice>
      {form && (
        <form className="panel form" onSubmit={save}>
          <div className="row">
            <Field label="Name"><input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></Field>
            <Field label="Title"><input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          </div>
          <fieldset className="checks"><legend>Services this person can perform</legend>
            {services.data?.map((s) => <label key={s._id} className="check"><input type="checkbox" checked={form.serviceIds.includes(s._id)} onChange={() => toggleSvc(s._id)} /><span>{s.name}</span></label>)}
          </fieldset>
          <div className="row">
            <Field label="Daily break from"><input type="time" value={brk.start} onChange={(e) => setBrk({ ...brk, start: e.target.value })} /></Field>
            <Field label="Daily break until"><input type="time" value={brk.end} onChange={(e) => setBrk({ ...brk, end: e.target.value })} /></Field>
          </div>
          <Field label="Days off" hint="Dates as YYYY-MM-DD, separated by commas"><input value={leave} onChange={(e) => setLeave(e.target.value)} placeholder="2027-01-14, 2027-01-15" /></Field>
          <label className="check"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /><span>Available for bookings</span></label>
          <div className="actions"><button className="btn">Save staff member</button><button type="button" className="btn secondary" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      <Loading error={staff.error} loading={staff.loading}>
        <div className="scroll"><table>
          <thead><tr><th>Name</th><th>Title</th><th>Services</th><th>Days off</th><th /></tr></thead>
          <tbody>{staff.data?.map((s) => (
            <tr key={s._id}><td>{s.displayName}{!s.isActive && <span className="muted"> (inactive)</span>}</td><td>{s.title}</td><td>{s.serviceIds.length}</td><td>{s.leaveDates.length}</td>
              <td className="actions"><button className="btn small secondary" onClick={() => edit(s)}>Edit</button><button className="btn small danger" onClick={() => remove(s)}>Remove</button></td></tr>
          ))}</tbody>
        </table></div>
      </Loading>
    </>
  );
}
