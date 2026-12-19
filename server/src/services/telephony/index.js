const crypto = require('crypto');
const env = require('../../config/env');
const { User, CallEvent, Notification, getSettings } = require('../../models');
const { notify, templates } = require('../notifications');

function verifySignature(rawBody, signature) {
  if (!env.telephonySecret || !signature || !rawBody) return false;
  const expected = crypto.createHmac('sha256', env.telephonySecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const normalise = (p) => String(p || '').replace(/[^\d+]/g, '');

/**
 * Handle a call event from a telephony provider. Only missed calls trigger a booking link,
 * only when enabled in settings, never for opted-out numbers, with a per-number cooldown.
 */
async function handleCallEvent({ callId, event, from }) {
  if (!callId) return { action: 'skipped:no_call_id' };
  const seen = await CallEvent.findOne({ callId });
  if (seen) return { action: 'duplicate' }; // idempotent

  const settings = await getSettings();
  const phone = normalise(from);
  const done = async (action) => {
    try { await CallEvent.create({ callId, event, from: phone, action }); } catch (e) { if (e.code !== 11000) throw e; }
    return { action };
  };

  if (event !== 'missed_call') return done('skipped:not_missed_call');
  if (!settings.callFollowup.enabled) return done('skipped:disabled');
  if (phone.length < 7) return done('skipped:no_number');

  let customer = await User.findOne({ phone, role: 'customer' });
  if (customer?.marketingOptOutAt) return done('skipped:opted_out');
  if (!customer) {
    if (!settings.callFollowup.allowUnknownCallers) return done('skipped:unknown_caller');
    customer = new User({ name: 'Caller', phone, role: 'customer', passwordHash: 'x' }); // transient, not saved
  }

  const since = new Date(Date.now() - settings.callFollowup.cooldownHours * 3600000);
  const recent = await Notification.findOne({ toAddress: phone, purpose: 'call_followup', createdAt: { $gte: since } });
  if (recent) return done('skipped:cooldown');

  const t = await templates();
  const log = await notify({ customer: { ...customer.toObject(), _id: customer.isNew ? undefined : customer._id, phone, communication: { channel: 'sms' } }, purpose: 'call_followup', body: t.callFollowup() });
  return done(log.status === 'sent' ? 'sent' : `skipped:${log.status}`);
}

module.exports = { verifySignature, handleCallEvent };
