import jwt from 'jsonwebtoken';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'glow_and_go_super_secret_luxury_key_2026';

export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
      tv: Number(user.tokenVersion || 0),
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const liveUser = await db.findOne('users', { id: decoded.id });
    if (!liveUser || liveUser.isActive === false) {
      return res.status(401).json({ error: 'Account no longer active' });
    }
    if (Number(decoded.tv || 0) !== Number(liveUser.tokenVersion || 0)) {
      return res.status(401).json({ error: 'Password was changed. Please sign in with the new password.' });
    }
    req.user = {
      id: liveUser.id,
      name: liveUser.name,
      email: liveUser.email,
      role: liveUser.role,
      branchId: liveUser.branchId,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function requireSuperAdmin(req, res, next) {
  if (req.user?.role !== 'superadmin') {
    return res.status(403).json({ error: 'Super Admin authorization required' });
  }
  return next();
}

/**
 * Resolves the authorized branch scope for the request.
 * Branch admins / staff are strictly locked to their own branchId.
 * Super Admin can query a specific branchId or 'all' (when allowAll is true).
 */
export function resolveBranchScope(req, { allowAll = false } = {}) {
  const requested = req.query.branchId || req.body?.branchId || req.params?.branchId;
  if (req.user.role === 'superadmin') {
    if (allowAll && (!requested || requested === 'all')) {
      return 'all';
    }
    if (requested && requested !== 'all') {
      return requested;
    }
    return allowAll ? 'all' : 'nidadavole';
  }
  return req.user.branchId;
}

export function ensureBranchAccess(req, targetBranchId) {
  if (req.user.role === 'superadmin') return true;
  return req.user.branchId === targetBranchId;
}

export async function logAudit({ req, branchId, action, entity, entityId, details }) {
  try {
    await db.insert('auditLogs', {
      id: uuid(),
      branchId: branchId || req?.user?.branchId || 'global',
      userId: req?.user?.id || 'system',
      userName: req?.user?.name || 'System',
      userRole: req?.user?.role || 'system',
      action,
      entity,
      entityId: entityId || '',
      details: details || '',
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[AuditLog] Failed:', err.message);
  }
}
