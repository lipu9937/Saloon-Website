import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';

export default function AdminLayout() {
  const { user } = useAuth();
  const manager = ['owner', 'manager'].includes(user.role);
  return (
    <div className="admin">
      <nav className="side" aria-label="Admin">
        <p className="muted who">{user.name}<br />{user.role}</p>
        {manager && <NavLink end to="/admin">Overview</NavLink>}
        <NavLink to="/admin/appointments">Appointments</NavLink>
        {manager && <>
          <NavLink to="/admin/services">Services</NavLink>
          <NavLink to="/admin/staff">Staff</NavLink>
          <NavLink to="/admin/customers">Customers</NavLink>
          <NavLink to="/admin/waitlist">Waitlist</NavLink>
          <NavLink to="/admin/messages">Messages</NavLink>
        </>}
        {user.role === 'owner' && <NavLink to="/admin/settings">Website & settings</NavLink>}
      </nav>
      <div className="admin-body"><Outlet /></div>
    </div>
  );
}
