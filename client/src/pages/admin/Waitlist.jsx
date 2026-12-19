import { api, fmtDateTime } from '../../api.js';
import { useLoad } from '../../hooks.js';
import { Loading, Status } from '../../components.jsx';

export default function Waitlist() {
  const { data, error, loading } = useLoad(() => api('/admin/waitlist'));
  return (
    <>
      <h1>Waitlist</h1>
      <p className="muted">When a matching appointment is cancelled, the oldest eligible entry is offered the slot and has a limited time to claim it.</p>
      <Loading error={error} loading={loading}>
        {data?.length === 0 ? <p className="muted">Nobody is on the waitlist.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Customer</th><th>Service</th><th>Date</th><th>Window</th><th>Status</th><th>Offer expires</th></tr></thead>
            <tbody>{data?.map((e) => (
              <tr key={e._id}><td>{e.customerId?.name}<br /><span className="muted">{e.customerId?.phone}</span></td><td>{e.serviceId?.name}</td><td>{e.date}</td><td>{e.fromTime} to {e.toTime}</td><td><Status value={e.status} /></td><td>{e.status === 'offered' && e.offerExpiresAt ? fmtDateTime(e.offerExpiresAt) : ''}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Loading>
    </>
  );
}
