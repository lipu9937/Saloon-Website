const cron = require('node-cron');
const { Appointment, User, getSettings } = require('../models');
const { notify, templates } = require('../services/notifications');
const { processExpiredOffers } = require('../services/waitlist');

/** Send reminders for confirmed appointments that start within the configured window. */
async function sendDueReminders(now = new Date()) {
  const settings = await getSettings();
  const until = new Date(now.getTime() + settings.reminderHours * 3600000);
  const due = await Appointment.find({ status: 'confirmed', active: true, reminderSentAt: null, startAt: { $gt: now, $lte: until } });
  const t = await templates();
  for (const appt of due) {
    // Atomically claim the reminder so overlapping runs never double-send.
    const claimed = await Appointment.findOneAndUpdate({ _id: appt._id, reminderSentAt: null, status: 'confirmed' }, { reminderSentAt: now });
    if (!claimed) continue;
    const customer = await User.findById(appt.customerId);
    if (customer) await notify({ customer, purpose: 'reminder', body: t.reminder(appt), appointmentId: appt._id });
  }
  return due.length;
}

/** One re-engagement message per inactive customer, respecting consent and cooldown. */
async function runReengagement(now = new Date()) {
  const settings = await getSettings();
  const cfg = settings.reEngagement;
  if (!cfg.enabled) return 0;
  const inactiveBefore = new Date(now.getTime() - cfg.inactiveDays * 86400000);
  const cooldownBefore = new Date(now.getTime() - cfg.cooldownDays * 86400000);
  const customers = await User.find({
    role: 'customer', isActive: true, 'consents.marketing': true, marketingOptOutAt: null,
    lastCompletedVisitAt: { $lt: inactiveBefore },
    $or: [{ lastReengagementAt: null }, { lastReengagementAt: { $lt: cooldownBefore } }],
  });
  const t = await templates();
  let sent = 0;
  for (const c of customers) {
    const upcoming = await Appointment.exists({ customerId: c._id, active: true, startAt: { $gt: now } });
    if (upcoming) continue;
    const log = await notify({ customer: c, purpose: 're_engagement', body: t.reEngagement(c), marketing: true });
    c.lastReengagementAt = now; // set even on skip/fail to avoid hammering invalid contacts
    await c.save();
    if (log.status === 'sent') sent += 1;
  }
  return sent;
}

const safe = (name, fn) => async () => {
  try { const n = await fn(); if (n) console.log(`[job:${name}] processed ${n}`); } catch (e) { console.error(`[job:${name}] failed`, e); }
};

function startJobs() {
  cron.schedule('* * * * *', safe('reminders', sendDueReminders));
  cron.schedule('* * * * *', safe('waitlist-expiry', processExpiredOffers));
  cron.schedule('0 10 * * *', safe('re-engagement', runReengagement));
  console.log('Background jobs started (reminders, waitlist expiry, re-engagement)');
}

module.exports = { startJobs, sendDueReminders, runReengagement };
