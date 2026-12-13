import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';
import { requireAuth, requireSuperAdmin, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    let customers = await db.find('customers', filter, (a, b) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0));
    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      customers = customers.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.customerCode || '').toLowerCase().includes(q)
      );
    }
    return res.json(customers);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/:id/history', requireAuth, async (req, res) => {
  try {
    const customer = await db.findOne('customers', { id: req.params.id });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    if (!ensureBranchAccess(req, customer.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const bills = await db.find('bills', { customerId: customer.id }, (a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.json({ customer, bills });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: false });
    if (!ensureBranchAccess(req, branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const { name, phone, email, notes } = req.body;
    if (!name && !phone) {
      return res.status(400).json({ error: 'Provide at least a name or phone number' });
    }
    const branch = await db.findOne('branches', { id: branchId });
    const count = await db.count('customers', { branchId });
    const doc = await db.insert('customers', {
      id: uuid(),
      branchId,
      customerCode: `CUS-${branch?.code || 'GG'}-${String(count + 1).padStart(3, '0')}`,
      name: (name || 'Studio Guest').trim(),
      phone: (phone || '').trim(),
      email: (email || '').trim(),
      notes: notes || '',
      visitsCount: 0,
      totalSpent: 0,
      lastVisitAt: null,
      createdAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId,
      action: 'CREATE',
      entity: 'customer',
      entityId: doc.id,
      details: `Registered customer ${doc.name}`,
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('customers', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Customer not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const updates = {};
    for (const k of ['name', 'phone', 'email', 'notes']) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    const updated = await db.updateOne('customers', { id: existing.id }, updates);
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const existing = await db.findOne('customers', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Customer not found' });
    await db.deleteOne('customers', { id: existing.id });
    await logAudit({
      req,
      branchId: existing.branchId,
      action: 'DELETE_CUSTOMER',
      entity: 'customer',
      entityId: existing.id,
      details: `Super Admin deleted customer ${existing.name}`,
    });
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
