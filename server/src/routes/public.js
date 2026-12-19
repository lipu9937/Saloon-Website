const router = require('express').Router();
const { Service, Staff, getSettings } = require('../models');
const { slotsForDate } = require('../services/availability');
const { isDateStr } = require('../utils/time');
const { HttpError, wrap } = require('../utils/http');

router.get('/business', wrap(async (_req, res) => {
  const s = (await getSettings()).toObject();
  const { businessName, tagline, phone, email, address, mapLink, instagram, announcement, openingHours, bookingRules, utcOffsetMinutes } = s;
  res.json({ businessName, tagline, phone, email, address, mapLink, instagram, announcement, openingHours, utcOffsetMinutes, cancellationDeadlineHours: bookingRules.cancellationDeadlineHours });
}));

router.get('/services', wrap(async (_req, res) => {
  const services = await Service.find({ isActive: true }).sort({ category: 1, name: 1 }).lean();
  const staff = await Staff.find({ isActive: true }).select('displayName title serviceIds').lean();
  res.json(services.map((s) => ({ ...s, staff: staff.filter((t) => t.serviceIds.some((id) => String(id) === String(s._id))).map((t) => ({ _id: t._id, displayName: t.displayName, title: t.title })) })));
}));

router.get('/services/:id', wrap(async (req, res) => {
  const s = await Service.findOne({ _id: req.params.id, isActive: true }).lean();
  if (!s) throw new HttpError(404, 'Service not found');
  res.json(s);
}));

router.get('/availability', wrap(async (req, res) => {
  const { serviceId, date, staffId } = req.query;
  if (!isDateStr(date || '')) throw new HttpError(400, 'date must be YYYY-MM-DD');
  const service = await Service.findOne({ _id: serviceId, isActive: true });
  if (!service) throw new HttpError(404, 'Service not found');
  const { slots } = await slotsForDate({ date, service, staffId: staffId || undefined });
  res.json({ date, slots });
}));

module.exports = router;
