import { Router } from 'express';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuid } from 'uuid';
import { db, getDbMode } from '../config/db.js';
import { requireAuth, requireSuperAdmin, resolveBranchScope, logAudit } from '../middleware/auth.js';
import { LADIES_SERVICES_CATALOG, resolveDefaultServiceImage } from '../seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUPS_DIR = process.env.VERCEL
  ? '/tmp/glowandgo-backups'
  : path.resolve(__dirname, '../../backups');

const router = Router();

router.get('/audit-logs', requireAuth, async (req, res) => {
  try {
    const scope = resolveBranchScope(req, { allowAll: true });
    let logs = await db.find('auditLogs', {}, (a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (scope !== 'all') {
      logs = logs.filter((l) => l.branchId === scope || l.branchId === 'global');
    }
    return res.json(logs.slice(0, 150));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/settings', requireAuth, async (req, res) => {
  try {
    const settings = await db.findOne('settings', { id: 'global-settings' });
    const branches = await db.find('branches', {});
    let backups = [];
    if (fs.existsSync(BACKUPS_DIR)) {
      backups = fs.readdirSync(BACKUPS_DIR)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, 10);
    }
    return res.json({ settings, branches, dbMode: getDbMode(), backups });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/settings', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const updated = await db.updateOne('settings', { id: 'global-settings' }, req.body);
    await logAudit({
      req,
      branchId: 'global',
      action: 'UPDATE_SETTINGS',
      entity: 'settings',
      entityId: 'global-settings',
      details: 'Updated studio global settings',
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/branches', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const {
      shortName,
      code,
      address = '',
      phone = '',
      gstin = '',
      googleReviewUrl = '',
      openingCash = 5000,
      adminName = '',
      adminEmail = '',
      adminPassword = '',
    } = req.body;

    if (!shortName || !String(shortName).trim()) {
      return res.status(400).json({ error: 'Branch name is required' });
    }
    const cleanShort = String(shortName).trim();
    const id = cleanShort.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!id) return res.status(400).json({ error: 'Invalid branch name' });

    const existing = await db.findOne('branches', { id });
    if (existing) {
      return res.status(400).json({ error: `Branch "${cleanShort}" already exists` });
    }

    const cleanCode = (code || cleanShort.slice(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'BRN';
    const branchDoc = await db.insert('branches', {
      id,
      code: cleanCode,
      name: `Glow & Go Studio – ${cleanShort}`,
      shortName: cleanShort,
      address: String(address || '').trim(),
      phone: String(phone || '').trim(),
      gstin: String(gstin || '').trim(),
      googleReviewUrl: String(googleReviewUrl || '').trim(),
      invoicePrefix: `GG-${cleanCode}`,
      invoiceCounter: 100,
      openingCash: Number(openingCash || 5000),
      isActive: true,
    });

    // Copy complete ladies beauty services catalogue with photos to the new branch
    const serviceDocs = LADIES_SERVICES_CATALOG.map((s) => ({
      id: uuid(),
      branchId: id,
      ...s,
      taxRate: 0,
      image: resolveDefaultServiceImage(s.name, s.category),
      isActive: true,
    }));
    await db.insertMany('services', serviceDocs);

    // Optionally create a Branch Admin login account
    let createdAdmin = null;
    if (adminEmail && String(adminEmail).trim() && adminPassword && String(adminPassword).trim().length >= 6) {
      const normalizedEmail = String(adminEmail).trim().toLowerCase();
      const clash = await db.findOne('users', { email: normalizedEmail });
      if (clash) {
        return res.status(400).json({ error: 'Branch created, but email is already used by another account', branch: branchDoc });
      }
      const passwordHash = await bcrypt.hash(String(adminPassword).trim(), 10);
      const userDoc = await db.insert('users', {
        id: `user-${id}-admin`,
        name: String(adminName || `${cleanShort} Branch Admin`).trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'branch_admin',
        branchId: id,
        phone: String(phone || '').trim(),
        isActive: true,
      });
      const { passwordHash: _, ...safe } = userDoc;
      createdAdmin = safe;
    }

    await logAudit({
      req,
      branchId: id,
      action: 'CREATE_BRANCH',
      entity: 'branch',
      entityId: id,
      details: `Added new branch ${branchDoc.name} with ${serviceDocs.length} services`,
    });
    const io = req.app.get('io');
    if (io) {
      io.emit('studio:branch_status', { branchId: id, isActive: true });
      io.emit('studio:update', { branchId: id, type: 'branch:created' });
    }

    return res.status(201).json({ branch: branchDoc, servicesAdded: serviceDocs.length, admin: createdAdmin });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/branches/:id', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'superadmin' && req.user.branchId !== req.params.id) {
      return res.status(403).json({ error: 'Unauthorized branch update' });
    }
    const allowed = ['name', 'shortName', 'address', 'phone', 'gstin', 'googleReviewUrl', 'openingCash', 'isActive'];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        if (k === 'openingCash') updates[k] = Number(req.body[k]);
        else if (k === 'isActive') updates[k] = Boolean(req.body[k]);
        else updates[k] = req.body[k];
      }
    }
    const updated = await db.updateOne('branches', { id: req.params.id }, updates);
    await logAudit({
      req,
      branchId: req.params.id,
      action: 'UPDATE_BRANCH',
      entity: 'branch',
      entityId: req.params.id,
      details: `Updated branch profile for ${req.params.id}`,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/branches/:id/status', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const existing = await db.findOne('branches', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Branch not found' });
    const nextActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive === false;
    const updated = await db.updateOne('branches', { id: req.params.id }, {
      isActive: nextActive,
      statusUpdatedAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId: req.params.id,
      action: nextActive ? 'BRANCH_OPENED' : 'BRANCH_SHUTDOWN',
      entity: 'branch',
      entityId: req.params.id,
      details: `${existing.shortName} branch was ${nextActive ? 'OPENED' : 'SHUT DOWN'} by ${req.user.name}`,
    });
    const io = req.app.get('io');
    if (io) {
      io.emit('studio:branch_status', { branchId: req.params.id, isActive: nextActive });
      io.emit('studio:update', { branchId: req.params.id, type: 'branch:status' });
    }
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/backup', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const snapshot = await db.exportAll();
    // Redact password hashes from downloadable backup or keep metadata clean
    if (Array.isArray(snapshot.users)) {
      snapshot.users = snapshot.users.map(({ passwordHash, ...rest }) => rest);
    }
    await logAudit({
      req,
      branchId: 'global',
      action: 'BACKUP_EXPORT',
      entity: 'database',
      entityId: 'snapshot',
      details: 'Exported full studio database backup',
    });
    res.setHeader('Content-Disposition', `attachment; filename="glow-and-go-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.json({ exportedAt: new Date().toISOString(), dbMode: getDbMode(), data: snapshot });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/users', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const users = await db.find('users', {});
    return res.json(users.map(({ passwordHash, ...rest }) => rest));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/users/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const target = await db.findOne('users', { id: req.params.id });
    if (!target) return res.status(404).json({ error: 'User account not found' });

    const updates = {};
    if (req.body.name !== undefined && String(req.body.name).trim()) {
      updates.name = String(req.body.name).trim();
    }
    if (req.body.email !== undefined && String(req.body.email).trim()) {
      const nextEmail = String(req.body.email).trim().toLowerCase();
      if (nextEmail !== target.email) {
        const clash = await db.findOne('users', { email: nextEmail });
        if (clash) return res.status(400).json({ error: 'Another account already uses this email' });
        updates.email = nextEmail;
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No name or email changes provided' });
    }
    const updated = await db.updateOne('users', { id: target.id }, updates);
    await logAudit({
      req,
      branchId: target.branchId || 'global',
      action: 'UPDATE_USER',
      entity: 'user',
      entityId: target.id,
      details: `Super Admin updated account ${updated.name} (${updated.email})`,
    });
    const { passwordHash, ...safeUser } = updated;
    return res.json(safeUser);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/users/:id/password', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || String(newPassword).trim().length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    const target = await db.findOne('users', { id: req.params.id });
    if (!target) return res.status(404).json({ error: 'User account not found' });

    const passwordHash = await bcrypt.hash(String(newPassword).trim(), 10);
    const nextVersion = Number(target.tokenVersion || 0) + 1;
    await db.updateOne('users', { id: target.id }, { passwordHash, tokenVersion: nextVersion });
    await logAudit({
      req,
      branchId: target.branchId || 'global',
      action: 'CHANGE_PASSWORD',
      entity: 'user',
      entityId: target.id,
      details: `Super Admin updated password for ${target.email} (old sessions signed out)`,
    });
    return res.json({ updated: true, email: target.email });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Change ALL portal account passwords at once (Super Admin only)
router.patch('/users-password-all', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || String(newPassword).trim().length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    const passwordHash = await bcrypt.hash(String(newPassword).trim(), 10);
    const allUsers = await db.find('users', {});
    for (const u of allUsers) {
      await db.updateOne('users', { id: u.id }, {
        passwordHash,
        tokenVersion: Number(u.tokenVersion || 0) + 1,
      });
    }
    await logAudit({
      req,
      branchId: 'global',
      action: 'CHANGE_ALL_PASSWORDS',
      entity: 'user',
      entityId: 'all',
      details: `Super Admin updated passwords for all ${allUsers.length} portal accounts`,
    });
    return res.json({ updatedCount: allUsers.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
