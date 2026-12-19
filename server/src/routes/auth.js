const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { User } = require('../models');
const { signToken, authenticate } = require('../middleware/auth');
const { HttpError, wrap, parse } = require('../utils/http');

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, phone: u.phone, role: u.role, communication: u.communication, consents: u.consents });

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  phone: z.string().trim().regex(/^\+?[\d\s-]{7,18}$/, 'Enter a valid phone number'),
  password: z.string().min(8).max(100),
  marketingConsent: z.boolean().optional(),
});

router.post('/register', wrap(async (req, res) => {
  const d = parse(registerSchema, req.body);
  if (await User.exists({ email: d.email.toLowerCase() })) throw new HttpError(409, 'An account with this email already exists');
  const user = await User.create({
    name: d.name, email: d.email, phone: d.phone.replace(/[\s-]/g, ''), role: 'customer',
    passwordHash: await bcrypt.hash(d.password, 10),
    consents: { marketing: !!d.marketingConsent, marketingUpdatedAt: new Date(), source: 'website_signup' },
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = parse(z.object({ email: z.string().email(), password: z.string().min(1) }), req.body);
  const user = await User.findOne({ email: email.toLowerCase() });
  const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new HttpError(401, 'Email or password is incorrect');
  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
module.exports.publicUser = publicUser;
