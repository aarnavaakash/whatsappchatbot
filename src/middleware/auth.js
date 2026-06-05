const logger = require('../utils/logger');

const basicAuth = (req, res, next) => {
  // Allow OPTIONS preflight request without auth
  if (req.method === 'OPTIONS') {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Akash WhatsApp AI Dashboard"');
    return res.status(401).json({ error: 'Authentication required' });
  }

  const auth = Buffer.from(authHeader.split(' ')[1] || '', 'base64').toString().toString().split(':');
  const user = auth[0];
  const pass = auth[1];

  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPass = process.env.ADMIN_PASS || 'akash-admin-2026';

  if (user === adminUser && pass === adminPass) {
    return next();
  }

  logger.warn(`Failed login attempt from IP: ${req.ip}`);
  res.setHeader('WWW-Authenticate', 'Basic realm="Akash WhatsApp AI Dashboard"');
  return res.status(401).json({ error: 'Invalid credentials' });
};

module.exports = basicAuth;
