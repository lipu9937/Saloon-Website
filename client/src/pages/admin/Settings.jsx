import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useLoad } from '../../hooks.js';
import { Field, Loading, Notice } from '../../components.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pick = (s) => ({
  businessName: s.businessName, tagline: s.tagline, phone: s.phone, email: s.email, address: s.address, mapLink: s.mapLink, instagram: s.instagram, announcement: s.announcement,
  utcOffsetMinutes: s.utcOffsetMinutes, openingHours: s.openingHours.map(({ closed, open, close }) => ({ closed: !!closed, open, close })),
  bookingRules: { ...s.bookingRules }, reminderHours: s.reminderHours, waitlistOfferMinutes: s.waitlistOfferMinutes,
  reEngagement: { ...s.reEngagement }, callFollowup: { ...s.callFollowup },
});
const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === '_id' ? undefined : v)));

export default function Settings() {
  const { data, error, loading } = useLoad(() => api('/admin/settings'));
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({ kind: 'success', text: '' });
  useEffect(() => { if (data) setF(strip(pick(data))); }, [data]);
  if (!f) return <Loading error={error} loading={loading} />;

  const top = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const nest = (g, k, num) => (e) => setF({ ...f, [g]: { ...f[g], [k]: e.target.type === 'checkbox' ? e.target.checked : num ? Number(e.target.value) : e.target.value } });
  const hours = (i, k) => (e) => setF({ ...f, openingHours: f.openingHours.map((h, j) => (j === i ? { ...h, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } : h)) });

  const save = async (e) => {
    e.preventDefault();
    try { await api('/admin/settings', { method: 'PATCH', body: f }); setMsg({ kind: 'success', text: 'Saved. The public website now shows these details.' }); } catch (x) { setMsg({ kind: 'error', text: x.message }); }
    window.scrollTo({ top: 0 });
  };

  return (
    <form className="form" onSubmit={save}>
      <h1>Website and settings</h1>
      <Notice kind={msg.kind}>{msg.text}</Notice>
      <h2>Business details</h2>
      <div className="row"><Field label="Business name"><input value={f.businessName} onChange={top('businessName')} /></Field><Field label="Tagline"><input value={f.tagline} onChange={top('tagline')} /></Field></div>
      <div className="row"><Field label="Phone"><input value={f.phone} onChange={top('phone')} /></Field><Field label="Email"><input value={f.email} onChange={top('email')} /></Field></div>
      <Field label="Address"><input value={f.address} onChange={top('address')} /></Field>
      <div className="row"><Field label="Map link"><input value={f.mapLink} onChange={top('mapLink')} /></Field><Field label="Instagram link"><input value={f.instagram} onChange={top('instagram')} /></Field></div>
      <Field label="Announcement banner" hint="Shown on the home page. Leave empty to hide."><input value={f.announcement} onChange={top('announcement')} /></Field>

      <h2>Opening hours</h2>
      {f.openingHours.map((h, i) => (
        <div key={i} className="hours-row">
          <span>{DAYS[i]}</span>
          <label className="check"><input type="checkbox" checked={h.closed} onChange={hours(i, 'closed')} /><span>Closed</span></label>
          <input type="time" disabled={h.closed} value={h.open} onChange={hours(i, 'open')} aria-label={`${DAYS[i]} opens`} />
          <input type="time" disabled={h.closed} value={h.close} onChange={hours(i, 'close')} aria-label={`${DAYS[i]} closes`} />
        </div>
      ))}
      <Field label="Timezone offset from UTC (minutes)" hint="India is 330. Update this if your region changes for daylight saving."><input type="number" value={f.utcOffsetMinutes} onChange={top('utcOffsetMinutes')} /></Field>

      <h2>Booking rules</h2>
      <div className="row">
        <Field label="Slot interval (minutes)"><input type="number" value={f.bookingRules.slotIntervalMinutes} onChange={nest('bookingRules', 'slotIntervalMinutes', true)} /></Field>
        <Field label="Minimum notice (minutes)"><input type="number" value={f.bookingRules.leadTimeMinutes} onChange={nest('bookingRules', 'leadTimeMinutes', true)} /></Field>
        <Field label="Book up to (days ahead)"><input type="number" value={f.bookingRules.maxAdvanceDays} onChange={nest('bookingRules', 'maxAdvanceDays', true)} /></Field>
        <Field label="Free cancellation until (hours before)"><input type="number" value={f.bookingRules.cancellationDeadlineHours} onChange={nest('bookingRules', 'cancellationDeadlineHours', true)} /></Field>
      </div>

      <h2>Automatic messages</h2>
      <div className="row">
        <Field label="Send reminder (hours before)"><input type="number" value={f.reminderHours} onChange={(e) => setF({ ...f, reminderHours: Number(e.target.value) })} /></Field>
        <Field label="Waitlist offer lasts (minutes)"><input type="number" value={f.waitlistOfferMinutes} onChange={(e) => setF({ ...f, waitlistOfferMinutes: Number(e.target.value) })} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.reEngagement.enabled} onChange={nest('reEngagement', 'enabled')} /><span>Invite inactive customers back (only customers who agreed to offers)</span></label>
      <div className="row">
        <Field label="Inactive after (days since last visit)"><input type="number" value={f.reEngagement.inactiveDays} onChange={nest('reEngagement', 'inactiveDays', true)} /></Field>
        <Field label="Wait between invitations (days)"><input type="number" value={f.reEngagement.cooldownDays} onChange={nest('reEngagement', 'cooldownDays', true)} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.callFollowup.enabled} onChange={nest('callFollowup', 'enabled')} /><span>Send the booking link after a missed call (needs a telephony provider connected)</span></label>
      <label className="check"><input type="checkbox" checked={f.callFollowup.allowUnknownCallers} onChange={nest('callFollowup', 'allowUnknownCallers')} /><span>Also message callers who are not customers yet</span></label>
      <button className="btn">Save changes</button>
    </form>
  );
}
