const { AuditLog } = require('../models');
const audit = (req, action, entityType, entityId, metadata) =>
  AuditLog.create({ actorId: req.user?._id, action, entityType, entityId: String(entityId || ''), metadata }).catch(() => {});
module.exports = { audit };
