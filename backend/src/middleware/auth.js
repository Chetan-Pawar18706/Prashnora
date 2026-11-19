import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

function getBearerToken(req) {
  const authHeader = req.headers.authorization;
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
}

async function resolveUser(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  return User.findById(payload.userId).select('-password');
}

export async function requireAuth(req, res, next) {
  try {
    const token = getBearerToken(req);

    if (!token) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    let user;
    try {
      user = await resolveUser(token);
    } catch {
      return res.status(401).json({ message: 'Invalid or expired token.' });
    }

    if (!user) {
      return res.status(401).json({ message: 'User not found.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

// Attaches req.user when a valid token is supplied, but never rejects the
// request. Used by public endpoints that behave differently for admins.
export async function optionalAuth(req, res, next) {
  const token = getBearerToken(req);

  if (!token) {
    return next();
  }

  try {
    const user = await resolveUser(token);
    if (user) {
      req.user = user;
    }
  } catch {
    // Invalid or expired credentials are ignored on public routes.
  }

  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to access this resource.' });
    }

    next();
  };
}
