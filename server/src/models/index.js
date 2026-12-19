const mongoose = require('mongoose');
const { Schema } = mongoose;
const oid = Schema.Types.ObjectId;

const defaultHours = () => [
  { closed: false, open: '11:00', close: '18:00' }, // Sun
  ...Array.from({ length: 6 }, () => ({ closed: false, open: '10:00', close: '20:00' })), // Mon-Sat
];

const User = mongoose.model(
  'User',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
      phone: { type: String, trim: true, index: true },
      passwordHash: { type: String, required: true },
      role: { type: String, enum: ['owner', 'manager', 'staff', 'customer'], default: 'customer', index: true },
      isActive: { type: Boolean, default: true },
      // Customer-only fields
      lastCompletedVisitAt: Date,
      totalVisits: { type: Number, default: 0 },
      totalSpend: { type: Number, default: 0 },
      tags: [String],
      notes: String,
      communication: { channel: { type: String, enum: ['sms', 'whatsapp', 'email'], default: 'sms' } },
      consents: {
        marketing: { type: Boolean, default: false },
        marketingUpdatedAt: Date,
        source: String,
      },
      marketingOptOutAt: Date,
      lastReengagementAt: Date,
    },
    { timestamps: true }
  )
);

const Service = mongoose.model(
  'Service',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      category: { type: String, required: true, trim: true, index: true },
      description: String,
      durationMinutes: { type: Number, required: true, min: 5 },
      bufferMinutes: { type: Number, default: 0, min: 0 },
      price: { type: Number, required: true, min: 0 },
      image: String,
      isActive: { type: Boolean, default: true, index: true },
    },
    { timestamps: true }
  )
);

const Staff = mongoose.model(
  'Staff',
  new Schema(
    {
      userId: { type: oid, ref: 'User' },
      displayName: { type: String, required: true, trim: true },
      title: String,
      serviceIds: [{ type: oid, ref: 'Service' }],
      // Array indexed by weekday (0 = Sunday). Missing / null entry = follow business hours.
      workingHours: [{ closed: Boolean, open: String, close: String }],
      breaks: [{ start: String, end: String }], // daily breaks, "HH:MM"
      leaveDates: [String], // "YYYY-MM-DD"
      isActive: { type: Boolean, default: true },
    },
    { timestamps: true }
  )
);

const appointmentSchema = new Schema(
  {
    customerId: { type: oid, ref: 'User', required: true, index: true },
    serviceId: { type: oid, ref: 'Service', required: true },
    staffId: { type: oid, ref: 'Staff', required: true },
    serviceName: String,
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    blockedUntil: { type: Date, required: true }, // endAt + service buffer
    status: { type: String, enum: ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'], default: 'confirmed', index: true },
    active: { type: Boolean, default: true }, // true while pending/confirmed -> blocks the slot
    priceSnapshot: Number,
    bookingSource: { type: String, default: 'website' },
    cancellationReason: String,
    notes: String, // internal notes
    idempotencyKey: String,
    reminderSentAt: Date,
    checkedInAt: Date,
  },
  { timestamps: true }
);
// Backstop against double-booking: one active appointment per staff member per start time.
appointmentSchema.index({ staffId: 1, startAt: 1 }, { unique: true, partialFilterExpression: { active: true } });
appointmentSchema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
const Appointment = mongoose.model('Appointment', appointmentSchema);

const WaitlistEntry = mongoose.model(
  'WaitlistEntry',
  new Schema(
    {
      customerId: { type: oid, ref: 'User', required: true, index: true },
      serviceId: { type: oid, ref: 'Service', required: true },
      date: { type: String, required: true }, // YYYY-MM-DD (business local)
      fromTime: { type: String, required: true }, // HH:MM
      toTime: { type: String, required: true },
      staffId: { type: oid, ref: 'Staff' }, // optional preference
      status: { type: String, enum: ['waiting', 'offered', 'booked', 'expired', 'cancelled'], default: 'waiting', index: true },
      offerToken: { type: String, index: true, sparse: true },
      offerExpiresAt: Date,
      offeredSlot: { startAt: Date, staffId: { type: oid, ref: 'Staff' } },
    },
    { timestamps: true }
  )
);

const Notification = mongoose.model(
  'Notification',
  new Schema(
    {
      customerId: { type: oid, ref: 'User', index: true },
      toAddress: String,
      appointmentId: { type: oid, ref: 'Appointment' },
      channel: String,
      purpose: { type: String, enum: ['booking_confirmation', 'reminder', 'waitlist_offer', 'call_followup', 're_engagement', 'cancellation'] },
      body: String,
      providerMessageId: String,
      status: { type: String, enum: ['queued', 'sent', 'delivered', 'failed', 'skipped'], default: 'queued', index: true },
      sentAt: Date,
      error: String,
    },
    { timestamps: true }
  )
);

const CallEvent = mongoose.model(
  'CallEvent',
  new Schema(
    {
      callId: { type: String, required: true, unique: true },
      event: String,
      from: String,
      action: String, // sent | skipped:<reason>
    },
    { timestamps: true }
  )
);

const AuditLog = mongoose.model(
  'AuditLog',
  new Schema(
    {
      actorId: { type: oid, ref: 'User' },
      action: String,
      entityType: String,
      entityId: String,
      metadata: Schema.Types.Mixed,
    },
    { timestamps: { createdAt: true, updatedAt: false } }
  )
);

const Settings = mongoose.model(
  'Settings',
  new Schema(
    {
      businessName: { type: String, default: 'Aurelia Salon & Spa' },
      tagline: { type: String, default: 'Hair, skin and spa rituals, by appointment.' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      address: { type: String, default: '' },
      mapLink: { type: String, default: '' },
      instagram: { type: String, default: '' },
      announcement: { type: String, default: '' },
      utcOffsetMinutes: { type: Number, default: 330 },
      openingHours: { type: [{ closed: Boolean, open: String, close: String }], default: defaultHours },
      bookingRules: {
        slotIntervalMinutes: { type: Number, default: 30 },
        leadTimeMinutes: { type: Number, default: 120 },
        maxAdvanceDays: { type: Number, default: 60 },
        cancellationDeadlineHours: { type: Number, default: 4 },
      },
      reminderHours: { type: Number, default: 24 },
      waitlistOfferMinutes: { type: Number, default: 30 },
      reEngagement: {
        enabled: { type: Boolean, default: false },
        inactiveDays: { type: Number, default: 90 },
        cooldownDays: { type: Number, default: 60 },
      },
      callFollowup: {
        enabled: { type: Boolean, default: false },
        allowUnknownCallers: { type: Boolean, default: false },
        cooldownHours: { type: Number, default: 24 },
      },
    },
    { timestamps: true }
  )
);

const getSettings = async () => (await Settings.findOne()) || Settings.create({});

module.exports = { User, Service, Staff, Appointment, WaitlistEntry, Notification, CallEvent, AuditLog, Settings, getSettings };
