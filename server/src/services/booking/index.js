const mongoose = require('mongoose');
const { Appointment, Service, getSettings } = require('../../models');
const { slotsForDate } = require('../availability');
const { notify, templates } = require('../notifications');
const { utcToLocal } = require('../../utils/time');
const { HttpError } = require('../../utils/http');

const ACTIVE = ['pending', 'confirmed'];

/**
 * Create an appointment. Availability is recalculated on the server at confirmation time.
 * Double-booking protection:
 *   1. slot must exist in freshly computed availability,
 *   2. a unique partial index blocks two active bookings with the same staff + start,
 *   3. after insert we verify no overlapping booking with a lower _id exists (handles
 *      different-length services overlapping) and roll back if one does.
 */
async function createAppointment({ customer, serviceId, staffId, startAt, idempotencyKey, source = 'website', holdEntryId, notifyCustomer = true, bypassNotice = false }) {
  const service = await Service.findById(serviceId);
  if (!service || !service.isActive) throw new HttpError(404, 'Service not available');

  if (idempotencyKey) {
    const existing = await Appointment.findOne({ customerId: customer._id, idempotencyKey });
    if (existing) return existing;
  }

  const start = new Date(startAt);
  if (Number.isNaN(+start)) throw new HttpError(400, 'Invalid start time');

  const settings = await getSettings();
  const local = utcToLocal(start, settings.utcOffsetMinutes);
  const { slots } = await slotsForDate({ date: local.date, service, staffId, excludeHoldId: holdEntryId, bypassNotice });
  const slot = slots.find((s) => s.startAt === start.toISOString());
  if (!slot) throw new HttpError(409, 'That time is no longer available. Please choose another slot.');

  let chosen = staffId ? String(staffId) : null;
  if (chosen && !slot.staffIds.includes(chosen)) throw new HttpError(409, 'That staff member is not available at this time.');
  if (!chosen) {
    // Pick the eligible staff member with the fewest bookings that day.
    const counts = await Appointment.aggregate([
      { $match: { active: true, staffId: { $in: slot.staffIds.map((id) => new mongoose.Types.ObjectId(id)) }, startAt: { $gte: new Date(start.getTime() - 12 * 3600000), $lt: new Date(start.getTime() + 12 * 3600000) } } },
      { $group: { _id: '$staffId', n: { $sum: 1 } } },
    ]);
    const load = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
    chosen = [...slot.staffIds].sort((a, b) => (load[a] || 0) - (load[b] || 0))[0];
  }

  const endAt = new Date(start.getTime() + service.durationMinutes * 60000);
  const blockedUntil = new Date(endAt.getTime() + (service.bufferMinutes || 0) * 60000);
  let appt;
  try {
    appt = await Appointment.create({
      customerId: customer._id, serviceId: service._id, staffId: chosen, serviceName: service.name,
      startAt: start, endAt, blockedUntil, status: 'confirmed', active: true,
      priceSnapshot: service.price, bookingSource: source, idempotencyKey,
    });
  } catch (e) {
    if (e.code === 11000) {
      if (idempotencyKey) {
        const again = await Appointment.findOne({ customerId: customer._id, idempotencyKey });
        if (again) return again;
      }
      throw new HttpError(409, 'That time was just booked by someone else. Please choose another slot.');
    }
    throw e;
  }

  const clash = await Appointment.findOne({
    _id: { $lt: appt._id }, active: true, staffId: chosen, startAt: { $lt: blockedUntil }, blockedUntil: { $gt: start },
  });
  if (clash) {
    await Appointment.deleteOne({ _id: appt._id });
    throw new HttpError(409, 'That time was just booked by someone else. Please choose another slot.');
  }

  if (notifyCustomer) {
    const t = await templates();
    notify({ customer, purpose: 'booking_confirmation', body: t.confirmation(appt), appointmentId: appt._id }).catch(() => {});
  }
  return appt;
}

/** Cancel an appointment, release the slot, and offer it to the waitlist. */
async function cancelAppointment(appt, { reason, notifyCustomer = true, skipWaitlist = false } = {}) {
  if (!ACTIVE.includes(appt.status)) throw new HttpError(400, `Appointment is already ${appt.status}`);
  appt.status = 'cancelled';
  appt.active = false;
  appt.cancellationReason = reason || undefined;
  await appt.save();

  if (notifyCustomer) {
    const { User } = require('../../models');
    const customer = await User.findById(appt.customerId);
    const t = await templates();
    if (customer) notify({ customer, purpose: 'cancellation', body: t.cancellation(appt), appointmentId: appt._id }).catch(() => {});
  }
  if (!skipWaitlist) {
    require('../waitlist').offerSlot({ serviceId: appt.serviceId, staffId: appt.staffId, startAt: appt.startAt }).catch((e) => console.error('waitlist offer failed', e));
  }
  return appt;
}

module.exports = { createAppointment, cancelAppointment, ACTIVE };
