import { api, fmtDateTime } from '../../api.js';
import { useLoad } from '../../hooks.js';
import { Loading, Status } from '../../components.jsx';

export default function Messages() {
  const { data, error, loading } = useLoad(() => api('/admin/notifications'));
  return (
    <>
      <h1>Messages</h1>
      <p className="muted">Every confirmation, reminder, waitlist offer, call follow-up and re-engagement message, with its delivery status.</p>
      <Loading error={error} loading={loading}>
        {data?.length === 0 ? <p className="muted">No messages have been sent yet.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>When</th><th>Customer</th><th>Type</th><th>Channel</th><th>Status</th><th>Details</th></tr></thead>
            <tbody>{data?.map((n) => (
              <tr key={n._id}><td>{fmtDateTime(n.createdAt)}</td><td>{n.customerId?.name || n.toAddress}</td><td>{n.purpose?.replace('_', ' ')}</td><td>{n.channel}</td><td><Status value={n.status} /></td><td className="muted">{n.error || n.body?.slice(0, 70)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Loading>
    </>
  );
}
