import { useState } from 'react';
import { api, money } from '../../api.js';
import { useLoad } from '../../hooks.js';
import { Field, Loading, Notice } from '../../components.jsx';

const blank = { name: '', category: 'Hair', description: '', durationMinutes: 60, bufferMinutes: 10, price: 0, isActive: true };

export default function Services() {
  const { data, error, loading, reload } = useLoad(() => api('/admin/services'));
  const [form, setForm] = useState(null);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = { ...form, durationMinutes: Number(form.durationMinutes), bufferMinutes: Number(form.bufferMinutes), price: Number(form.price) };
    delete body._id; delete body.createdAt; delete body.updatedAt; delete body.__v;
    try { await api(form._id ? `/admin/services/${form._id}` : '/admin/services', { method: form._id ? 'PUT' : 'POST', body }); setForm(null); reload(); } catch (x) { setErr(x.message); }
  };
  const remove = async (s) => {
    if (!window.confirm(`Delete ${s.name}? Services with past bookings are hidden instead of deleted.`)) return;
    try { await api(`/admin/services/${s._id}`, { method: 'DELETE' }); reload(); } catch (x) { setErr(x.message); }
  };
  const toggle = async (s) => {
    const { _id, createdAt, updatedAt, __v, ...rest } = s;
    try { await api(`/admin/services/${_id}`, { method: 'PUT', body: { ...rest, isActive: !s.isActive } }); reload(); } catch (x) { setErr(x.message); }
  };

  return (
    <>
      <div className="between"><h1>Services</h1><button className="btn" onClick={() => setForm({ ...blank })}>Add a service</button></div>
      <Notice>{err}</Notice>
      {form && (
        <form className="panel form" onSubmit={save}>
          <h3>{form._id ? 'Edit service' : 'New service'}</h3>
          <div className="row">
            <Field label="Name"><input required value={form.name} onChange={set('name')} /></Field>
            <Field label="Category" hint="For example Hair, Skin, Spa, Makeup, Nails, Packages"><input required value={form.category} onChange={set('category')} /></Field>
          </div>
          <Field label="Description"><textarea rows={2} value={form.description || ''} onChange={set('description')} /></Field>
          <div className="row">
            <Field label="Duration (minutes)"><input type="number" min="5" required value={form.durationMinutes} onChange={set('durationMinutes')} /></Field>
            <Field label="Buffer after (minutes)"><input type="number" min="0" value={form.bufferMinutes} onChange={set('bufferMinutes')} /></Field>
            <Field label="Price (₹)"><input type="number" min="0" required value={form.price} onChange={set('price')} /></Field>
          </div>
          <label className="check"><input type="checkbox" checked={form.isActive} onChange={set('isActive')} /><span>Published on the website</span></label>
          <div className="actions"><button className="btn">Save service</button><button type="button" className="btn secondary" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      <Loading error={error} loading={loading}>
        <div className="scroll"><table>
          <thead><tr><th>Service</th><th>Category</th><th>Duration</th><th>Price</th><th>Status</th><th /></tr></thead>
          <tbody>{data?.map((s) => (
            <tr key={s._id}><td>{s.name}</td><td>{s.category}</td><td>{s.durationMinutes} min</td><td>{money(s.price)}</td>
              <td><span className={`badge ${s.isActive ? 'confirmed' : 'cancelled'}`}>{s.isActive ? 'published' : 'hidden'}</span></td>
              <td className="actions"><button className="btn small secondary" onClick={() => setForm(s)}>Edit</button><button className="btn small secondary" onClick={() => toggle(s)}>{s.isActive ? 'Unpublish' : 'Publish'}</button><button className="btn small danger" onClick={() => remove(s)}>Delete</button></td></tr>
          ))}</tbody>
        </table></div>
      </Loading>
    </>
  );
}
