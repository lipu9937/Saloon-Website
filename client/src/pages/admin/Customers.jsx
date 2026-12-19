import { useState } from 'react';
import { api, downloadBlob, fmtDate, money } from '../../api.js';
import { useLoad } from '../../hooks.js';
import { Loading, Notice } from '../../components.jsx';

export default function Customers() {
  const [q, setQ] = useState('');
  const { data, error, loading } = useLoad(() => api(`/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`), [q]);
  const [err, setErr] = useState('');
  return (
    <>
      <div className="between"><h1>Customers</h1><button className="btn secondary" onClick={() => downloadBlob('/admin/customers.csv', 'customers.csv').catch((e) => setErr(e.message))}>Export CSV</button></div>
      <Notice>{err}</Notice>
      <input className="search" placeholder="Search by name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} />
      <Loading error={error} loading={loading}>
        <div className="scroll"><table>
          <thead><tr><th>Name</th><th>Contact</th><th>Visits</th><th>Spend</th><th>Last visit</th><th>Marketing</th></tr></thead>
          <tbody>{data?.map((c) => (
            <tr key={c._id}><td>{c.name}</td><td>{c.phone}<br /><span className="muted">{c.email}</span></td><td>{c.totalVisits}</td><td>{money(c.totalSpend)}</td>
              <td>{c.lastCompletedVisitAt ? fmtDate(c.lastCompletedVisitAt) : 'No visits yet'}</td><td>{c.marketingOptOutAt ? 'Opted out' : c.consents?.marketing ? 'Consented' : 'No consent'}</td></tr>
          ))}</tbody>
        </table></div>
        {data?.length === 0 && <p className="muted">No customers found.</p>}
      </Loading>
    </>
  );
}
