const router = require('express').Router();
const { z } = require('zod');
const { Appointment, WaitlistEntry, Service, getSettings } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { createAppointment, cancelAppointment, ACTIVE } = require('../services/booking');
const waitlist = require('../services/waitlist');
const { isDateStr, toMin } = require('../utils/time');
const { HttpError, wrap, parse } = require('../utils/http');

router.use(authenticate, requireRole('customer'));

const bookSchema = z.object({
  serviceId: z.string().min(1),
  staffId: z.string().min(1).optional().nullable(),
  startAt: z.string().min(1),
  idempotencyKey: z.string().min(8).max(80).optional(),
});

// Always scope by customerId: customers can never touch another customer's data.
const own = async (req) => {
  const a = await Appointment.findOne({ _id: req.params.id, customerId: req.user._id });
  if (!a) throw new HttpError(404, 'Appointment not found');
  return a;
};
const assertPolicy = async (appt) => {
  const s = await getSettings();
  const deadline = new Date(appt.startAt.getTime() - s.bookingRules.cancellationDeadlineHours * 3600000);
  if (new Date() > deadline) throw new HttpError(400, `Changes are allowed up to ${s.bookingRules.cancellationDeadlineHours} hours before the appointment. Please call us.`);
};

router.post('/appointments', wrap(async (req, res) => {
  const d = parse(bookSchema, req.body);
  const appt = await createAppointment({ customer: req.user, serviceId: d.serviceId, staffId: d.staffId || undefined, startAt: d.startAt, idempotencyKey: d.idempotencyKey });
  res.status(201).json(appt);
}));

router.get('/appointments', wrap(async (req, res) => {
  const list = await Appointment.find({ customerId: req.user._id }).sort({ startAt: -1 }).populate('staffId', 'displayName').lean();
  res.json(list);
}));

router.get('/appointments/:id', wrap(async (req, res) => res.json(await own(req))));

router.patch('/appointments/:id/cancel', wrap(async (req, res) => {
  const appt = await own(req);
  if (!ACTIVE.includes(appt.status)) throw new HttpError(400, `Appointment is already ${appt.status}`);
  await assertPolicy(appt);
  res.json(await cancelAppointment(appt, { reason: 'Cancelled by customer' }));
}));

router.patch('/appointments/:id/reschedule', wrap(async (req, res) => {
  const { startAt, staffId } = parse(z.object({ startAt: z.string().min(1), staffId: z.string().optional().nullable() }), req.body);
  const old = await own(req);
  if (!ACTIVE.includes(old.status)) throw new HttpError(400, `Appointment is already ${old.status}`);
  await assertPolicy(old);
  const fresh = await createAppointment({ customer: req.user, serviceId: old.serviceId, staffId: staffId || undefined, startAt, source: 'reschedule' });
  await cancelAppointment(old, { reason: 'Rescheduled by customer', notifyCustomer: false });
  res.json(fresh);
}));

/* ---------- Waitlist ---------- */
const waitSchema = z.object({
  serviceId: z.string().min(1),
  date: z.string().refine(isDateStr, 'date must be YYYY-MM-DD'),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/),
  toTime: z.string().regex(/^\d{2}:\d{2}$/),
  staffId: z.string().optional().nullable(),
});

router.post('/waitlist', wrap(async (req, res) => {
  const d = parse(waitSchema, req.body);
  if (toMin(d.fromTime) >= toMin(d.toTime)) throw new HttpError(400, 'End time must be after start time');
  const service = await Service.findOne({ _id: d.serviceId, isActive: true });
  if (!service) throw new HttpError(404, 'Service not available');
  const dup = await WaitlistEntry.findOne({ customerId: req.user._id, serviceId: d.serviceId, date: d.date, status: { $in: ['waiting', 'offered'] } });
  if (dup) throw new HttpError(409, 'You are already on the waitlist for this service and date');
  const entry = await WaitlistEntry.create({ ...d, staffId: d.staffId || undefined, customerId: req.user._id });
  res.status(201).json(entry);
}));

router.get('/waitlist', wrap(async (req, res) => {
  res.json(await WaitlistEntry.find({ customerId: req.user._id, status: { $in: ['waiting', 'offered'] } }).populate('serviceId', 'name').select('-offerToken').lean());
}));

router.delete('/waitlist/:id', wrap(async (req, res) => {
  const e = await WaitlistEntry.findOne({ _id: req.params.id, customerId: req.user._id });
  if (!e) throw new HttpError(404, 'Waitlist entry not found');
  const wasOffered = e.status === 'offered';
  e.status = 'cancelled';
  e.offerToken = undefined;
  await e.save();
  // Declining an offer passes the slot to the next person.
  if (wasOffered && e.offeredSlot?.startAt) waitlist.offerSlot({ startAt: e.offeredSlot.startAt, staffId: e.offeredSlot.staffId, serviceId: e.serviceId }).catch(() => {});
  res.json({ ok: true });
}));

router.get('/waitlist/offer/:token', wrap(async (req, res) => {
  const e = await waitlist.getOffer(req.params.token, req.user._id);
  const service = await Service.findById(e.serviceId).lean();
  res.json({ service: { name: service.name, price: service.price, durationMinutes: service.durationMinutes }, startAt: e.offeredSlot.startAt, expiresAt: e.offerExpiresAt });
}));

router.post('/waitlist/claim/:token', wrap(async (req, res) => {
  res.status(201).json(await waitlist.claimOffer(req.params.token, req.user));
}));

router.patch('/communication-preferences', wrap(async (req, res) => {
  const d = parse(z.object({ channel: z.enum(['sms', 'whatsapp', 'email']).optional(), marketing: z.boolean().optional() }), req.body);
  if (d.channel) req.user.communication = { channel: d.channel };
  if (d.marketing !== undefined) {
    req.user.consents = { marketing: d.marketing, marketingUpdatedAt: new Date(), source: 'account_settings' };
    req.user.marketingOptOutAt = d.marketing ? undefined : new Date();
  }
  await req.user.save();
  res.json({ communication: req.user.communication, consents: req.user.consents });
}));

module.exports = router;
