// Demo data: `npm run seed` (safe to re-run; it resets users, services, staff and appointments)
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDb } = require('./config/db');
const { User, Service, Staff, Appointment, WaitlistEntry, Notification, Settings } = require('./models');

async function seedDemoData() {
  await Promise.all([User, Service, Staff, Appointment, WaitlistEntry, Notification, Settings].map((m) => m.deleteMany({})));
  const hash = (p) => bcrypt.hash(p, 10);

  await Settings.create({
    businessName: 'Aurelia Salon & Spa', tagline: 'Hair, skin and spa rituals, by appointment.',
    phone: '+91 98765 43210', email: 'hello@aurelia.example', address: '12 Station Square, Bhubaneswar, Odisha',
    mapLink: 'https://maps.google.com', announcement: 'Book any facial this month and add a scalp massage for free.',
  });

  const owner = await User.create({ name: 'Salon Owner', email: 'owner@salon.test', phone: '+910000000001', role: 'owner', passwordHash: await hash('Owner@12345') });
  await User.create({ name: 'Front Desk Manager', email: 'manager@salon.test', phone: '+910000000002', role: 'manager', passwordHash: await hash('Manager@12345') });
  const staffUser = await User.create({ name: 'Anika Rao', email: 'staff@salon.test', phone: '+910000000003', role: 'staff', passwordHash: await hash('Staff@12345') });
  await User.create({ name: 'Demo Customer', email: 'customer@salon.test', phone: '+919999999999', role: 'customer', passwordHash: await hash('Customer@12345'), consents: { marketing: true, source: 'seed' } });

  const svc = await Service.insertMany([
    { name: 'Haircut & Styling', category: 'Hair', description: 'Consultation, wash, cut and blow-dry.', durationMinutes: 60, bufferMinutes: 10, price: 800 },
    { name: 'Hair Colour', category: 'Hair', description: 'Full colour with a gloss finish.', durationMinutes: 120, bufferMinutes: 15, price: 2800 },
    { name: 'Keratin Smoothing', category: 'Hair', description: 'Long-lasting frizz control treatment.', durationMinutes: 150, bufferMinutes: 15, price: 4500 },
    { name: 'Signature Facial', category: 'Skin', description: 'Deep cleanse, exfoliation, mask and massage.', durationMinutes: 60, bufferMinutes: 10, price: 1800 },
    { name: 'De-tan Treatment', category: 'Skin', description: 'Brightening treatment for sun-exposed skin.', durationMinutes: 45, bufferMinutes: 10, price: 1200 },
    { name: 'Aromatherapy Massage', category: 'Spa', description: 'Full-body massage with warm essential oils.', durationMinutes: 90, bufferMinutes: 15, price: 3200 },
    { name: 'Head & Shoulder Massage', category: 'Spa', description: 'Targeted relief for tension.', durationMinutes: 30, bufferMinutes: 5, price: 700 },
    { name: 'Bridal Makeup', category: 'Makeup', description: 'Trial-ready, long-wear bridal look.', durationMinutes: 120, bufferMinutes: 20, price: 9000 },
    { name: 'Gel Manicure', category: 'Nails', description: 'Shape, cuticle care and gel polish.', durationMinutes: 45, bufferMinutes: 5, price: 900 },
  ]);
  const by = (cat) => svc.filter((s) => s.category === cat).map((s) => s._id);

  await Staff.insertMany([
    { userId: staffUser._id, displayName: 'Anika Rao', title: 'Senior stylist', serviceIds: [...by('Hair'), ...by('Makeup')], breaks: [{ start: '13:00', end: '14:00' }] },
    { displayName: 'Meera Das', title: 'Skin therapist', serviceIds: [...by('Skin'), ...by('Nails')], breaks: [{ start: '13:30', end: '14:30' }] },
    { displayName: 'Rohan Patra', title: 'Massage therapist', serviceIds: [...by('Spa'), ...by('Skin')], breaks: [{ start: '14:00', end: '15:00' }] },
  ]);

  console.log('\nSeeded demo data. Sign-in accounts:');
  console.log('  Owner     owner@salon.test     Owner@12345');
  console.log('  Manager   manager@salon.test   Manager@12345');
  console.log('  Staff     staff@salon.test     Staff@12345');
  console.log('  Customer  customer@salon.test  Customer@12345\n');
}

module.exports = { seedDemoData };

if (require.main === module) {
  connectDb()
    .then(seedDemoData)
    .then(() => mongoose.disconnect())
    .then(() => process.exit(0))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
