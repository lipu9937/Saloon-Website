import { Link } from 'react-router-dom';
import { api, money, time12 } from '../api.js';
import { useLoad } from '../hooks.js';
import { Loading } from '../components.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function Home({ business }) {
  const { data: services, error, loading } = useLoad(() => api('/public/services'));
  const groups = {};
  (services || []).forEach((s) => (groups[s.category] ||= []).push(s));

  return (
    <>
      <section className="hero">
        <div>
          <h1>{business.businessName}</h1>
          <p className="lede">{business.tagline}</p>
          {business.announcement && <p className="announce">{business.announcement}</p>}
          <Link to="/book" className="btn">Book an appointment</Link>
        </div>
        <aside aria-label="Opening hours">
          <h2>Opening hours</h2>
          <dl className="hours">
            {ORDER.map((d) => {
              const h = business.openingHours[d];
              return (<div key={d}><dt>{DAYS[d]}</dt><dd>{h.closed ? 'Closed' : `${time12(h.open)} – ${time12(h.close)}`}</dd></div>);
            })}
          </dl>
        </aside>
      </section>

      <section className="page" id="services">
        <h2 className="section-title">Services and prices</h2>
        <Loading error={error} loading={loading}>
          <div className="menu">
            {Object.entries(groups).map(([cat, list]) => (
              <div key={cat} className="menu-group">
                <h3>{cat}</h3>
                {list.map((s) => (
                  <div key={s._id} className="menu-item">
                    <div className="menu-line">
                      <span className="menu-name">{s.name}</span>
                      <span className="leader" aria-hidden="true" />
                      <span className="menu-price">{money(s.price)}</span>
                    </div>
                    <p className="muted">{s.description} {s.durationMinutes} min{s.staff.length ? `, with ${s.staff.map((t) => t.displayName).join(', ')}` : ''}.</p>
                    <Link to={`/book?service=${s._id}`} className="small-link">Book {s.name}</Link>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {!services?.length && <p className="muted">Services will appear here once the salon publishes them.</p>}
        </Loading>
      </section>

      <section className="page contact">
        <h2 className="section-title">Visit us</h2>
        <p>{business.address}</p>
        <p>{[business.phone, business.email].filter(Boolean).join(', ')}</p>
        {business.mapLink && <p><a href={business.mapLink} target="_blank" rel="noreferrer">Open in maps</a></p>}
      </section>
    </>
  );
}
