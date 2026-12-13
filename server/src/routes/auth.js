import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../config/db.js';
import { requireAuth, signToken, logAudit } from '../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const user = await db.findOne('users', { email: email.trim().toLowerCase() });
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const branches = await db.find('branches', {});
    if (user.role !== 'superadmin' && user.branchId) {
      const userBranch = branches.find((b) => b.id === user.branchId);
      if (userBranch && userBranch.isActive === false) {
        return res.status(403).json({
          error: `${userBranch.shortName} branch is currently shut down by Super Admin. Please contact Super Admin to reopen.`,
        });
      }
    }
    const token = signToken(user);
    const settings = await db.findOne('settings', { id: 'global-settings' });

    await logAudit({
      branchId: user.branchId || 'global',
      action: 'LOGIN',
      entity: 'user',
      entityId: user.id,
      details: `${user.name} signed in`,
      req: { user },
    });

    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId,
        phone: user.phone,
      },
      branches: user.role === 'superadmin'
        ? branches
        : branches.filter((b) => b.id === user.branchId),
      settings,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await db.findOne('users', { id: req.user.id });
    if (!user) return res.status(404).json({ error: 'User not found' });
    const branches = await db.find('branches', {});
    const settings = await db.findOne('settings', { id: 'global-settings' });
    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId,
        phone: user.phone,
      },
      branches: user.role === 'superadmin'
        ? branches
        : branches.filter((b) => b.id === user.branchId),
      settings,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
