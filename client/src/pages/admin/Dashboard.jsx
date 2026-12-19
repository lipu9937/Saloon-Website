import { Navigate } from 'react-router-dom';
import { api, fmtTime, money } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useLoad } from '../../hooks.js';
import { Loading, Status } from '../../components.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const { data: d, error, loading } = useLoad(() => (user.role === 'staff' ? Promise.resolve(null) : api('/admin/dashboard')));
  if (user.role === 'staff') return <Navigate to="/admin/appointments" replace />;
  const stat = (label, value) => <div className="stat"><div className="stat-n">{value}</div><div className="muted">{label}</div></div>;
  return (
    <>
      <h1>Overview</h1>
      <Loading error={error} loading={loading}>
        {d && (
          <>
            <div className="stats">
              {stat('Appointments today', d.today)}
              {stat('Next 7 days', d.upcoming)}
              {stat('Completed this month', d.completedMonth)}
              {stat('Cancelled this month', d.cancelledMonth)}
              {stat('No-shows this month', d.noShowMonth)}
              {stat('Revenue this month', money(d.revenueMonth))}
              {stat('New customers (30 days)', d.newCustomers)}
              {stat('Inactive customers', d.inactiveCustomers)}
              {stat('On the waitlist', d.waitlist)}
              {stat('Failed messages (7 days)', d.failedMessages)}
            </div>
            <div className="two">
              <div>
                <h2>Today</h2>
                {d.todayList.length === 0 ? <p className="muted">No appointments today.</p> : (
                  <table><tbody>{d.todayList.map((a) => (
                    <tr key={a._id}><td>{fmtTime(a.startAt)}</td><td>{a.customerId?.name}</td><td>{a.serviceName}</td><td>{a.staffId?.displayName}</td><td><Status value={a.status} /></td></tr>
                  ))}</tbody></table>
                )}
              </div>
              <div>
                <h2>Popular this month</h2>
                {d.popular.length === 0 ? <p className="muted">No bookings yet this month.</p> : <table><tbody>{d.popular.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.count}</td></tr>)}</tbody></table>}
              </div>
            </div>
          </>
        )}
      </Loading>
    </>
  );
}
