const router = require('express').Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { User, Service, Staff, Appointment, WaitlistEntry, Notification, Settings, getSettings } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { createAppointment, cancelAppointment, ACTIVE } = require('../services/booking');
const { slotsForDate } = require('../services/availability');
const { localToUtc, utcToLocal, isDateStr } = require('../utils/time');
const { audit } = require('../utils/audit');
const { HttpError, wrap, parse } = require('../utils/http');

router.use(authenticate, requireRole('owner', 'manager', 'staff'));
const manage = requireRole('owner', 'manager');

/* ---------- Dashboard ---------- */
router.get('/dashboard', manage, wrap(async (_req, res) => {
  const s = await getSettings();
  const now = new Date();
  const today = utcToLocal(now, s.utcOffsetMinutes).date;
  const dayStart = localToUtc(today, 0, s.utcOffsetMinutes);
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  monthStart.setTime(monthStart.getTime() - s.utcOffsetMinutes * 60000);
  const week = new Date(now.getTime() + 7 * 86400000);

  const [todayCount, upcoming, completedMonth, cancelledMonth, noShowMonth, revenue, popular, newCustomers, inactive, waiting, failedMsgs, todayList] = await Promise.all([
    Appointment.countDocuments({ startAt: { $gte: dayStart, $lt: dayEnd }, status: { $in: [...ACTIVE, 'completed'] } }),
    Appointment.countDocuments({ active: true, startAt: { $gte: now, $lt: week } }),
    Appointment.countDocuments({ status: 'completed', startAt: { $gte: monthStart } }),
    Appointment.countDocuments({ status: 'cancelled', startAt: { $gte: monthStart } }),
    Appointment.countDocuments({ status: 'no_show', startAt: { $gte: monthStart } }),
    Appointment.aggregate([{ $match: { status: 'completed', startAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$priceSnapshot' } } }]),
    Appointment.aggregate([{ $match: { status: { $in: [...ACTIVE, 'completed'] }, startAt: { $gte: monthStart } } }, { $group: { _id: '$serviceName', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 5 }]),
    User.countDocuments({ role: 'customer', createdAt: { $gte: new Date(now.getTime() - 30 * 86400000) } }),
    User.countDocuments({ role: 'customer', lastCompletedVisitAt: { $lt: new Date(now.getTime() - s.reEngagement.inactiveDays * 86400000) } }),
    WaitlistEntry.countDocuments({ status: { $in: ['waiting', 'offered'] } }),
    Notification.countDocuments({ status: 'failed', createdAt: { $gte: new Date(now.getTime() - 7 * 86400000) } }),
    Appointment.find({ startAt: { $gte: dayStart, $lt: dayEnd }, status: { $in: [...ACTIVE, 'completed'] } }).sort({ startAt: 1 }).populate('customerId', 'name phone').populate('staffId', 'displayName').lean(),
  ]);
  res.json({
    today: todayCount, upcoming, completedMonth, cancelledMonth, noShowMonth,
    revenueMonth: revenue[0]?.total || 0, popular: popular.map((p) => ({ name: p._id, count: p.count })),
    newCustomers, inactiveCustomers: inactive, waitlist: waiting, failedMessages: failedMsgs, todayList,
  });
}));

/* ---------- Services ---------- */
const serviceSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(50),
  description: z.string().max(600).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(600),
  bufferMinutes: z.coerce.number().int().min(0).max(120).default(0),
  price: z.coerce.number().min(0),
  image: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
});
router.get('/services', wrap(async (_req, res) => res.json(await Service.find().sort({ category: 1, name: 1 }).lean())));
router.post('/services', manage, wrap(async (req, res) => {
  const s = await Service.create(parse(serviceSchema, req.body));
  audit(req, 'create', 'Service', s._id);
  res.status(201).json(s);
}));
router.put('/services/:id', manage, wrap(async (req, res) => {
  const s = await Service.findByIdAndUpdate(req.params.id, parse(serviceSchema, req.body), { new: true });
  if (!s) throw new HttpError(404, 'Service not found');
  audit(req, 'update', 'Service', s._id, { price: s.price, isActive: s.isActive });
  res.json(s);
}));
router.delete('/services/:id', manage, wrap(async (req, res) => {
  const used = await Appointment.exists({ serviceId: req.params.id });
  if (used) {
    await Service.findByIdAndUpdate(req.params.id, { isActive: false });
    audit(req, 'deactivate', 'Service', req.params.id);
    return res.json({ ok: true, deactivated: true });
  }
  await Service.findByIdAndDelete(req.params.id);
  audit(req, 'delete', 'Service', req.params.id);
  res.json({ ok: true });
}));

/* ---------- Staff ---------- */
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const staffSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  title: z.string().max(80).optional(),
  serviceIds: z.array(z.string()).default([]),
  leaveDates: z.array(z.string().refine(isDateStr)).default([]),
  breaks: z.array(z.object({ start: hhmm, end: hhmm })).default([]),
  workingHours: z.array(z.object({ closed: z.boolean().optional(), open: hhmm.optional(), close: hhmm.optional() })).max(7).default([]),
  isActive: z.boolean().default(true),
});
router.get('/staff', wrap(async (_req, res) => res.json(await Staff.find().sort({ displayName: 1 }).lean())));
router.post('/staff', manage, wrap(async (req, res) => {
  const s = await Staff.create(parse(staffSchema, req.body));
  audit(req, 'create', 'Staff', s._id);
  res.status(201).json(s);
}));
router.put('/staff/:id', manage, wrap(async (req, res) => {
  const s = await Staff.findByIdAndUpdate(req.params.id, parse(staffSchema, req.body), { new: true });
  if (!s) throw new HttpError(404, 'Staff member not found');
  audit(req, 'update', 'Staff', s._id);
  res.json(s);
}));
router.delete('/staff/:id', manage, wrap(async (req, res) => {
  const used = await Appointment.exists({ staffId: req.params.id });
  if (used) await Staff.findByIdAndUpdate(req.params.id, { isActive: false });
  else await Staff.findByIdAndDelete(req.params.id);
  audit(req, used ? 'deactivate' : 'delete', 'Staff', req.params.id);
  res.json({ ok: true, deactivated: !!used });
}));

/* ---------- Appointments ---------- */
const staffScope = async (req) => (req.user.role === 'staff' ? (await Staff.findOne({ userId: req.user._id }))?._id || null : undefined);

router.get('/appointments', wrap(async (req, res) => {
  const { from, to, status, staffId, q } = req.query;
  const f = {};
  if (from || to) f.startAt = { ...(from && { $gte: new Date(from) }), ...(to && { $lt: new Date(to) }) };
  if (status) f.status = status;
  const scope = await staffScope(req);
  if (scope === null) return res.json([]); // staff user without a staff profile
  if (scope) f.staffId = scope;
  else if (staffId) f.staffId = staffId;
  let list = await Appointment.find(f).sort({ startAt: 1 }).limit(500).populate('customerId', 'name phone email').populate('staffId', 'displayName').lean();
  if (q) {
    const needle = String(q).toLowerCase();
    list = list.filter((a) => [a.customerId?.name, a.customerId?.phone, a.serviceName].some((v) => (v || '').toLowerCase().includes(needle)));
  }
  res.json(list);
}));

router.post('/appointments', manage, wrap(async (req, res) => {
  const d = parse(z.object({
    customerId: z.string().optional(),
    name: z.string().trim().min(2).optional(),
    phone: z.string().trim().min(7).optional(),
    serviceId: z.string(), staffId: z.string().optional().nullable(), startAt: z.string(),
  }), req.body);
  let customer;
  if (d.customerId) customer = await User.findOne({ _id: d.customerId, role: 'customer' });
  else if (d.name && d.phone) {
    const phone = d.phone.replace(/[\s-]/g, '');
    customer = await User.findOne({ phone, role: 'customer' });
    // Walk-in / phone booking: create a customer record without a usable login.
    if (!customer) customer = await User.create({ name: d.name, phone, role: 'customer', passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10) });
  }
  if (!customer) throw new HttpError(400, 'Provide a customer, or a name and phone number');
  const appt = await createAppointment({ customer, serviceId: d.serviceId, staffId: d.staffId || undefined, startAt: d.startAt, source: 'admin', bypassNotice: true });
  audit(req, 'create', 'Appointment', appt._id);
  res.status(201).json(appt);
}));

router.patch('/appointments/:id/status', wrap(async (req, res) => {
  const d = parse(z.object({ status: z.enum(['confirmed', 'cancelled', 'completed', 'no_show']).optional(), reason: z.string().max(200).optional(), notes: z.string().max(1000).optional(), checkedIn: z.boolean().optional() }), req.body);
  const appt = await Appointment.findById(req.params.id);
  if (!appt) throw new HttpError(404, 'Appointment not found');
  const scope = await staffScope(req);
  if (req.user.role === 'staff' && (!scope || String(scope) !== String(appt.staffId))) throw new HttpError(403, 'This appointment is not assigned to you');
  if (req.user.role === 'staff' && d.status === 'cancelled') throw new HttpError(403, 'Ask a manager to cancel appointments');

  if (d.notes !== undefined) appt.notes = d.notes;
  if (d.checkedIn) appt.checkedInAt = new Date();
  if (d.status === 'cancelled') {
    await appt.save();
    await cancelAppointment(appt, { reason: d.reason || 'Cancelled by salon' });
  } else if (d.status && d.status !== appt.status) {
    if (!ACTIVE.includes(appt.status)) throw new HttpError(400, `Appointment is already ${appt.status}`);
    appt.status = d.status;
    appt.active = d.status === 'confirmed';
    await appt.save();
    if (d.status === 'completed') {
      await User.findByIdAndUpdate(appt.customerId, { $max: { lastCompletedVisitAt: appt.startAt }, $inc: { totalVisits: 1, totalSpend: appt.priceSnapshot || 0 } });
    }
  } else await appt.save();
  audit(req, `status:${d.status || 'note'}`, 'Appointment', appt._id);
  res.json(appt);
}));

router.get('/availability', manage, wrap(async (req, res) => {
  const { serviceId, date, staffId } = req.query;
  if (!isDateStr(date || '')) throw new HttpError(400, 'date must be YYYY-MM-DD');
  const service = await Service.findById(serviceId);
  if (!service) throw new HttpError(404, 'Service not found');
  const { slots } = await slotsForDate({ date, service, staffId: staffId || undefined, bypassNotice: true }); // staff may book inside the customer lead time
  res.json({ date, slots });
}));

/* ---------- Customers ---------- */
router.get('/customers', manage, wrap(async (req, res) => {
  const f = { role: 'customer' };
  if (req.query.q) { const re = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); f.$or = [{ name: re }, { phone: re }, { email: re }]; }
  res.json(await User.find(f).select('-passwordHash').sort({ createdAt: -1 }).limit(500).lean());
}));

router.get('/customers.csv', manage, wrap(async (_req, res) => {
  const list = await User.find({ role: 'customer' }).select('-passwordHash').lean();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Name', 'Phone', 'Email', 'Visits', 'Total spend', 'Last visit', 'Marketing consent']].concat(
    list.map((c) => [c.name, c.phone, c.email, c.totalVisits, c.totalSpend, c.lastCompletedVisitAt?.toISOString().slice(0, 10) || '', c.consents?.marketing ? 'yes' : 'no'])
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="customers.csv"');
  res.send(rows.map((r) => r.map((v) => (/^[=+\-@]/.test(String(v ?? '')) ? esc(`'${v}`) : esc(v))).join(',')).join('\n'));
}));

router.patch('/customers/:id', manage, wrap(async (req, res) => {
  const d = parse(z.object({ notes: z.string().max(1000).optional(), tags: z.array(z.string().max(30)).max(10).optional() }), req.body);
  const c = await User.findOneAndUpdate({ _id: req.params.id, role: 'customer' }, d, { new: true }).select('-passwordHash');
  if (!c) throw new HttpError(404, 'Customer not found');
  audit(req, 'update', 'Customer', c._id);
  res.json(c);
}));

/* ---------- Waitlist, notifications ---------- */
router.get('/waitlist', manage, wrap(async (_req, res) => {
  res.json(await WaitlistEntry.find().sort({ createdAt: -1 }).limit(200).populate('customerId', 'name phone').populate('serviceId', 'name').select('-offerToken').lean());
}));
router.get('/notifications', manage, wrap(async (_req, res) => {
  res.json(await Notification.find().sort({ createdAt: -1 }).limit(200).populate('customerId', 'name').lean());
}));

/* ---------- Settings ---------- */
const dayHours = z.object({ closed: z.boolean(), open: hhmm, close: hhmm });
const settingsSchema = z.object({
  businessName: z.string().trim().min(2).max(100), tagline: z.string().max(160), phone: z.string().max(30), email: z.string().max(120),
  address: z.string().max(240), mapLink: z.string().max(500), instagram: z.string().max(200), announcement: z.string().max(240),
  utcOffsetMinutes: z.coerce.number().int().min(-720).max(840),
  openingHours: z.array(dayHours).length(7),
  bookingRules: z.object({ slotIntervalMinutes: z.coerce.number().int().min(5).max(120), leadTimeMinutes: z.coerce.number().int().min(0), maxAdvanceDays: z.coerce.number().int().min(1).max(365), cancellationDeadlineHours: z.coerce.number().min(0) }),
  reminderHours: z.coerce.number().min(1).max(168),
  waitlistOfferMinutes: z.coerce.number().int().min(5).max(1440),
  reEngagement: z.object({ enabled: z.boolean(), inactiveDays: z.coerce.number().int().min(7), cooldownDays: z.coerce.number().int().min(7) }),
  callFollowup: z.object({ enabled: z.boolean(), allowUnknownCallers: z.boolean(), cooldownHours: z.coerce.number().min(1) }),
}).partial();

router.get('/settings', manage, wrap(async (_req, res) => res.json(await getSettings())));
router.patch('/settings', requireRole('owner'), wrap(async (req, res) => {
  const d = parse(settingsSchema, req.body);
  const s = await getSettings();
  s.set(d);
  await s.save();
  audit(req, 'update', 'Settings', s._id, { keys: Object.keys(d) });
  res.json(s);
}));

module.exports = router;
