const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const { HttpError, wrap } = require('../utils/http');

const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

// Always re-load the user so deactivated accounts and role changes take effect immediately.
const authenticate = wrap(async (req, _res, next) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) throw new HttpError(401, 'Please sign in');
  let payload;
  try { payload = jwt.verify(h.slice(7), env.jwtSecret); } catch { throw new HttpError(401, 'Session expired. Please sign in again'); }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw new HttpError(401, 'Account not available');
  req.user = user;
  next();
});

const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'You do not have permission to do that'));

module.exports = { signToken, authenticate, requireRole };
