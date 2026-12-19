const test = require('node:test');
const assert = require('node:assert/strict');
const { computeSlots } = require('../src/services/availability');

// 2030-01-07 is a Monday. Business: Mon 10:00-14:00, IST (+330).
const hours = Array.from({ length: 7 }, () => ({ closed: false, open: '10:00', close: '14:00' }));
const settings = { utcOffsetMinutes: 330, openingHours: hours, bookingRules: { slotIntervalMinutes: 30, leadTimeMinutes: 0, maxAdvanceDays: 5000 } };
const service = { durationMinutes: 60, bufferMinutes: 0 };
const now = new Date('2029-01-01T00:00:00Z');
const base = { date: '2030-01-07', service, settings, now };
const staff = [{ _id: 's1', isActive: true }];
const utc = (hhmm) => new Date(`2030-01-07T${hhmm}:00+05:30`);

test('generates slots that fit inside opening hours', () => {
  const slots = computeSlots({ ...base, staff });
  assert.equal(slots[0].time, '10:00');
  assert.equal(slots.at(-1).time, '13:00'); // 60 min service must finish by 14:00
  assert.equal(slots[0].startAt, utc('10:00').toISOString());
});

test('existing appointments and buffers block overlapping slots', () => {
  const busy = [{ staffId: 's1', startAt: utc('11:00'), blockedUntil: utc('12:00') }];
  const times = computeSlots({ ...base, staff, busy }).map((s) => s.time);
  assert.deepEqual(times, ['10:00', '12:00', '12:30', '13:00']);
});

test('buffer time after a service blocks the next start', () => {
  const svc = { durationMinutes: 60, bufferMinutes: 30 };
  const busy = [{ staffId: 's1', startAt: utc('10:00'), blockedUntil: utc('11:30') }];
  const times = computeSlots({ ...base, service: svc, staff, busy }).map((s) => s.time);
  assert.ok(!times.includes('11:00'));
  assert.ok(times.includes('11:30'));
});

test('staff leave, breaks and closed days are excluded', () => {
  assert.equal(computeSlots({ ...base, staff: [{ _id: 's1', leaveDates: ['2030-01-07'] }] }).length, 0);
  const withBreak = computeSlots({ ...base, staff: [{ _id: 's1', breaks: [{ start: '12:00', end: '13:00' }] }] }).map((s) => s.time);
  assert.ok(!withBreak.includes('12:00') && !withBreak.includes('11:30') && withBreak.includes('13:00'));
  const closed = { ...settings, openingHours: hours.map(() => ({ closed: true })) };
  assert.equal(computeSlots({ ...base, staff, settings: closed }).length, 0);
});

test('lead time hides slots that start too soon', () => {
  const soon = new Date(utc('10:00').getTime() - 60 * 60000);
  const s = { ...settings, bookingRules: { ...settings.bookingRules, leadTimeMinutes: 120 } };
  const times = computeSlots({ ...base, staff, settings: s, now: soon }).map((x) => x.time);
  assert.equal(times[0], '11:00');
});

test('"any staff" slot lists every free staff member', () => {
  const two = [{ _id: 's1' }, { _id: 's2' }];
  const busy = [{ staffId: 's1', startAt: utc('10:00'), blockedUntil: utc('11:00') }];
  const slots = computeSlots({ ...base, staff: two, busy });
  assert.deepEqual(slots.find((s) => s.time === '10:00').staffIds, ['s2']);
  assert.deepEqual(slots.find((s) => s.time === '11:00').staffIds, ['s1', 's2']);
});

test('staff can bypass the customer notice period but never book in the past', () => {
  const s = { ...settings, bookingRules: { ...settings.bookingRules, leadTimeMinutes: 600 } };
  const soon = new Date(utc('10:00').getTime() - 30 * 60000);
  const customer = computeSlots({ ...base, staff, settings: s, now: soon }).map((x) => x.time);
  const admin = computeSlots({ ...base, staff, settings: s, now: soon, bypassNotice: true }).map((x) => x.time);
  assert.equal(customer.length, 0);
  assert.equal(admin[0], '10:00');
  const late = new Date(utc('11:10').getTime());
  assert.equal(computeSlots({ ...base, staff, settings: s, now: late, bypassNotice: true })[0].time, '11:30');
});
