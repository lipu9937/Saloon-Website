const env = require('../../config/env');
const { Notification, getSettings } = require('../../models');
const { formatLocal } = require('../../utils/time');

/* ---------- Providers ---------- */
const providers = {
  console: {
    async send({ channel, to, body }) {
      console.log(`\n[message:${channel}] to ${to}\n${body}\n`);
      return { id: `console-${Date.now()}` };
    },
  },
  twilio: {
    async send({ channel, to, body }) {
      const { sid, token, smsFrom, whatsappFrom } = env.twilio;
      if (!sid || !token) throw new Error('Twilio credentials are not configured');
      const wa = channel === 'whatsapp';
      const from = wa ? whatsappFrom : smsFrom;
      if (!from) throw new Error(`Twilio ${wa ? 'WhatsApp' : 'SMS'} sender is not configured`);
      const params = new URLSearchParams({ To: wa ? `whatsapp:${to}` : to, From: wa ? `whatsapp:${from.replace(/^whatsapp:/, '')}` : from, Body: body });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Twilio error ${res.status}`);
      return { id: data.sid };
    },
  },
};
const provider = () => providers[env.messagingProvider] || providers.console;

/**
 * Send a message to a customer. Never throws: a provider outage must not lose a booking.
 * Marketing messages (marketing: true) require recorded consent and no opt-out.
 */
async function notify({ customer, purpose, body, appointmentId, marketing = false }) {
  const channel = customer.communication?.channel || 'sms';
  const to = channel === 'email' ? customer.email : customer.phone;
  const log = await Notification.create({ customerId: customer._id, appointmentId, channel, purpose, body, toAddress: to, status: 'queued' });

  const skip = async (reason) => {
    log.status = 'skipped';
    log.error = reason;
    await log.save();
    return log;
  };
  if (!to) return skip(`No ${channel === 'email' ? 'email address' : 'phone number'} on file`);
  if (marketing && (!customer.consents?.marketing || customer.marketingOptOutAt)) return skip('No marketing consent');
  if (channel === 'email' && env.messagingProvider !== 'console') return skip('Email provider is not configured');

  try {
    const r = await provider().send({ channel, to, body });
    log.status = 'sent';
    log.providerMessageId = r.id;
    log.sentAt = new Date();
  } catch (e) {
    log.status = 'failed';
    log.error = e.message;
  }
  await log.save();
  return log;
}

/* ---------- Templates (deterministic text, no invented availability) ---------- */
async function templates() {
  const s = await getSettings();
  const o = s.utcOffsetMinutes;
  const link = (p) => `${env.clientUrl}${p}`;
  const policy = `Free cancellation up to ${s.bookingRules.cancellationDeadlineHours}h before your appointment.`;
  return {
    s,
    confirmation: (a) => `Hi! Your ${a.serviceName} at ${s.businessName} is confirmed for ${formatLocal(a.startAt, o)}. ${s.address ? s.address + '. ' : ''}${policy} Manage: ${link('/my-appointments')}`,
    reminder: (a) => `Reminder: ${a.serviceName} at ${s.businessName} on ${formatLocal(a.startAt, o)}. Need to change it? ${link('/my-appointments')}`,
    cancellation: (a) => `Your ${a.serviceName} appointment on ${formatLocal(a.startAt, o)} at ${s.businessName} has been cancelled.`,
    waitlistOffer: (entry, slotStart, serviceName) =>
      `Good news from ${s.businessName}: a slot opened for ${serviceName} on ${formatLocal(slotStart, o)}. Claim it within ${s.waitlistOfferMinutes} minutes: ${link('/claim/' + entry.offerToken)}`,
    callFollowup: () => `Hi! Thanks for contacting ${s.businessName}. See our services and book your preferred time here: ${link('/book')}. Reply STOP to opt out.`,
    reEngagement: (c) => `Hi ${c.name.split(' ')[0]}, it's been a while since your last visit to ${s.businessName}. We'd love to welcome you back! Book here: ${link('/book')}. Reply STOP to opt out.`,
  };
}

module.exports = { notify, templates };
