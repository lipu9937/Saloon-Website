const { toMin, fromMin, localToUtc, weekdayOf } = require('../../utils/time');

/**
 * Pure availability calculation (no database access, easy to test).
 * Returns [{ time: 'HH:MM', startAt: ISO string, staffIds: [id, ...] }]
 *
 * busy: [{ staffId, startAt, blockedUntil }]  (existing appointments + active slot holds)
 */
function computeSlots({ date, service, staff, busy = [], settings, now = new Date(), bypassNotice = false }) {
  const offset = settings.utcOffsetMinutes;
  const rules = settings.bookingRules;
  const wd = weekdayOf(date);
  const biz = settings.openingHours[wd];
  if (!biz || biz.closed) return [];

  const step = rules.slotIntervalMinutes;
  const duration = service.durationMinutes;
  const need = duration + (service.bufferMinutes || 0);
  // bypassNotice lets staff book inside the customer lead time (never in the past).
  const earliest = now.getTime() + (bypassNotice ? 0 : rules.leadTimeMinutes * 60000);
  const latest = now.getTime() + rules.maxAdvanceDays * 86400000;
  const slots = new Map();

  for (const s of staff) {
    if (s.isActive === false) continue;
    if ((s.leaveDates || []).includes(date)) continue;
    const own = s.workingHours && s.workingHours[wd];
    const hours = own && (own.open || own.closed) ? own : biz;
    if (hours.closed) continue;

    const from = Math.max(toMin(biz.open), toMin(hours.open));
    const to = Math.min(toMin(biz.close), toMin(hours.close));
    const mine = busy.filter((b) => String(b.staffId) === String(s._id));

    for (let t = from; t + duration <= to; t += step) {
      const inBreak = (s.breaks || []).some((b) => t < toMin(b.end) && t + duration > toMin(b.start));
      if (inBreak) continue;

      const start = localToUtc(date, t, offset);
      const startMs = start.getTime();
      if (startMs < earliest || startMs > latest) continue;
      const blockedUntilMs = startMs + need * 60000;
      const clash = mine.some((b) => +new Date(b.startAt) < blockedUntilMs && +new Date(b.blockedUntil) > startMs);
      if (clash) continue;

      const key = fromMin(t);
      if (!slots.has(key)) slots.set(key, { time: key, startAt: start.toISOString(), staffIds: [] });
      slots.get(key).staffIds.push(String(s._id));
    }
  }
  return [...slots.values()].sort((a, b) => a.time.localeCompare(b.time));
}

/** Database-backed availability for one service on one local date. */
async function slotsForDate({ date, service, staffId, excludeHoldId, now = new Date(), bypassNotice = false }) {
  const { Staff, Appointment, WaitlistEntry, getSettings } = require('../../models');
  const settings = await getSettings();
  const filter = { isActive: true, serviceIds: service._id };
  if (staffId) filter._id = staffId;
  const staff = await Staff.find(filter).lean();
  if (!staff.length) return { settings, staff, slots: [] };

  const dayStart = localToUtc(date, 0, settings.utcOffsetMinutes);
  const from = new Date(dayStart.getTime() - 86400000);
  const to = new Date(dayStart.getTime() + 2 * 86400000);
  const staffIds = staff.map((s) => s._id);

  const [appts, holds] = await Promise.all([
    Appointment.find({ active: true, staffId: { $in: staffIds }, startAt: { $gte: from, $lt: to } }).select('staffId startAt blockedUntil').lean(),
    WaitlistEntry.find({
      status: 'offered',
      offerExpiresAt: { $gt: now },
      'offeredSlot.staffId': { $in: staffIds },
      ...(excludeHoldId ? { _id: { $ne: excludeHoldId } } : {}),
    }).lean(),
  ]);

  // A slot offered to a waitlisted customer is held until the offer expires.
  const holdBusy = [];
  for (const h of holds) {
    const svc = await require('../../models').Service.findById(h.serviceId).lean();
    if (!svc) continue;
    const startAt = h.offeredSlot.startAt;
    holdBusy.push({
      staffId: h.offeredSlot.staffId,
      startAt,
      blockedUntil: new Date(+startAt + (svc.durationMinutes + (svc.bufferMinutes || 0)) * 60000),
    });
  }

  const slots = computeSlots({ date, service, staff, busy: [...appts, ...holdBusy], settings, now, bypassNotice });
  return { settings, staff, slots };
}

module.exports = { computeSlots, slotsForDate };
