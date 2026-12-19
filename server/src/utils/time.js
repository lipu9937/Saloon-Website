// Dates are stored in UTC. The business timezone is a fixed UTC offset in
// minutes (e.g. 330 for India). Daylight-saving regions should update the
// offset in settings or swap in a timezone library.
const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
};
const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// Local calendar date (YYYY-MM-DD) + minutes since local midnight -> UTC Date
const localToUtc = (dateStr, minutes, offset) => {
  const [y, mo, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d) + (minutes - offset) * 60000);
};

const utcToLocal = (date, offset) => {
  const l = new Date(new Date(date).getTime() + offset * 60000);
  return {
    date: `${l.getUTCFullYear()}-${pad(l.getUTCMonth() + 1)}-${pad(l.getUTCDate())}`,
    minutes: l.getUTCHours() * 60 + l.getUTCMinutes(),
    weekday: l.getUTCDay(),
  };
};

const weekdayOf = (dateStr) => new Date(`${dateStr}T00:00:00Z`).getUTCDay();
const isDateStr = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

const formatLocal = (date, offset) => {
  const l = new Date(new Date(date).getTime() + offset * 60000);
  const h = l.getUTCHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]}, ${h12}:${pad(l.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
};

module.exports = { toMin, fromMin, localToUtc, utcToLocal, weekdayOf, isDateStr, formatLocal };
