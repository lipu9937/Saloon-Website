const crypto = require('crypto');
const { WaitlistEntry, Service, User, getSettings } = require('../../models');
const { slotsForDate } = require('../availability');
const { notify, templates } = require('../notifications');
const { utcToLocal, toMin } = require('../../utils/time');
const { HttpError } = require('../../utils/http');

/**
 * A slot has just been released. Offer it to the oldest eligible waitlist entry.
 * The customer must confirm: nothing is booked automatically.
 */
async function offerSlot({ startAt, staffId, serviceId }) {
  const settings = await getSettings();
  const start = new Date(startAt);
  const local = utcToLocal(start, settings.utcOffsetMinutes);
  const candidates = await WaitlistEntry.find({ status: 'waiting', date: local.date }).sort({ createdAt: 1 });

  for (const entry of candidates) {
    if (local.minutes < toMin(entry.fromTime) || local.minutes > toMin(entry.toTime)) continue;
    if (entry.staffId && String(entry.staffId) !== String(staffId)) continue;
    const service = await Service.findById(entry.serviceId);
    if (!service || !service.isActive) continue;

    // The released slot must really work for THIS entry's service (duration/buffer).
    const { slots } = await slotsForDate({ date: local.date, service, staffId });
    const slot = slots.find((s) => s.startAt === start.toISOString() && s.staffIds.includes(String(staffId)));
    if (!slot) continue;

    const customer = await User.findById(entry.customerId);
    if (!customer || !customer.isActive) continue;

    entry.status = 'offered';
    entry.offerToken = crypto.randomBytes(24).toString('hex');
    entry.offerExpiresAt = new Date(Date.now() + settings.waitlistOfferMinutes * 60000);
    entry.offeredSlot = { startAt: start, staffId };
    await entry.save();

    const t = await templates();
    await notify({ customer, purpose: 'waitlist_offer', body: t.waitlistOffer(entry, start, service.name) });
    return entry;
  }
  return null;
}

/** Expire stale offers and pass each slot to the next eligible customer. */
async function processExpiredOffers(now = new Date()) {
  const stale = await WaitlistEntry.find({ status: 'offered', offerExpiresAt: { $lte: now } });
  for (const entry of stale) {
    entry.status = 'expired';
    entry.offerToken = undefined;
    await entry.save();
    if (entry.offeredSlot?.startAt) {
      await offerSlot({ startAt: entry.offeredSlot.startAt, staffId: entry.offeredSlot.staffId, serviceId: entry.serviceId });
    }
  }
  return stale.length;
}

async function getOffer(token, customerId) {
  const entry = await WaitlistEntry.findOne({ offerToken: token, status: 'offered' });
  if (!entry || String(entry.customerId) !== String(customerId)) throw new HttpError(404, 'This offer is no longer available');
  if (entry.offerExpiresAt <= new Date()) throw new HttpError(410, 'This offer has expired');
  return entry;
}

async function claimOffer(token, customer) {
  const entry = await getOffer(token, customer._id);
  const { createAppointment } = require('../booking');
  const appt = await createAppointment({
    customer, serviceId: entry.serviceId, staffId: entry.offeredSlot.staffId, startAt: entry.offeredSlot.startAt,
    source: 'waitlist', holdEntryId: entry._id, idempotencyKey: `waitlist-${entry._id}`,
  });
  entry.status = 'booked';
  entry.offerToken = undefined;
  await entry.save();
  return appt;
}

module.exports = { offerSlot, processExpiredOffers, getOffer, claimOffer };
