import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { api, setBusinessOffset } from './api.js';
import { useAuth } from './auth.jsx';
import Home from './pages/Home.jsx';
import Book from './pages/Book.jsx';
import { AuthPage } from './pages/Auth.jsx';
import MyAppointments from './pages/MyAppointments.jsx';
import Claim from './pages/Claim.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import Appointments from './pages/admin/Appointments.jsx';
import Services from './pages/admin/Services.jsx';
import Staff from './pages/admin/Staff.jsx';
import Customers from './pages/admin/Customers.jsx';
import Waitlist from './pages/admin/Waitlist.jsx';
import Messages from './pages/admin/Messages.jsx';
import Settings from './pages/admin/Settings.jsx';

function Shell({ business }) {
  const { user, logout } = useAuth();
  const staffSide = user && user.role !== 'customer';
  return (
    <>
      <header className="site-header">
        <Link to="/" className="brand">{business?.businessName || 'Salon & Spa'}</Link>
        <nav>
          <NavLink to="/book">Book</NavLink>
          {user?.role === 'customer' && <NavLink to="/my-appointments">My appointments</NavLink>}
          {staffSide && <NavLink to="/admin">Dashboard</NavLink>}
          {user ? <button className="link" onClick={logout}>Sign out</button> : <NavLink to="/login">Sign in</NavLink>}
        </nav>
      </header>
      <main><Outlet /></main>
      <footer className="site-footer">
        <span>{business?.businessName}</span>
        {business?.phone && <span>{business.phone}</span>}
        {business?.address && <span>{business.address}</span>}
      </footer>
    </>
  );
}

function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="page muted">Loading…</p>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const [business, setBusiness] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/public/business').then((b) => { setBusinessOffset(b.utcOffsetMinutes); setBusiness(b); document.title = b.businessName; }).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="page notice error">{error}</p>;
  if (!business) return <p className="page muted">Loading…</p>;

  return (
    <Routes>
      <Route element={<Shell business={business} />}>
        <Route index element={<Home business={business} />} />
        <Route path="book" element={<Book />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="my-appointments" element={<RequireAuth roles={['customer']}><MyAppointments /></RequireAuth>} />
        <Route path="claim/:token" element={<RequireAuth roles={['customer']}><Claim /></RequireAuth>} />
        <Route path="admin" element={<RequireAuth roles={['owner', 'manager', 'staff']}><AdminLayout /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="appointments" element={<Appointments />} />
          <Route path="services" element={<Services />} />
          <Route path="staff" element={<Staff />} />
          <Route path="customers" element={<Customers />} />
          <Route path="waitlist" element={<Waitlist />} />
          <Route path="messages" element={<Messages />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<p className="page">Page not found. <Link to="/">Back to the home page</Link></p>} />
      </Route>
    </Routes>
  );
}
