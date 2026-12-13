import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';
import { requireAuth, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

export const EXPENSE_CATEGORIES = [
  'Staff salaries',
  'Shop rent',
  'Electricity',
  'Water bills',
  'Products and materials',
  'Maintenance',
  'Marketing',
  'Internet and software',
  'Other expenses',
];

function emitLiveUpdate(req, branchId, type) {
  const io = req.app.get('io');
  if (io) {
    io.emit('studio:update', { branchId, type, timestamp: new Date().toISOString() });
  }
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    let expenses = await db.find('expenses', filter, (a, b) => (b.date || '').localeCompare(a.date || ''));
    if (req.query.category && req.query.category !== 'All') {
      expenses = expenses.filter((e) => e.category === req.query.category);
    }
    return res.json({ expenses, categories: EXPENSE_CATEGORIES });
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
    const { category, title, amount, paymentMethod, date, notes } = req.body;
    if (!title || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Expense title and positive amount are required' });
    }
    const doc = await db.insert('expenses', {
      id: uuid(),
      branchId,
      category: category || 'Other expenses',
      title: title.trim(),
      amount: Number(amount),
      paymentMethod: paymentMethod || 'Cash',
      date: date || new Date().toISOString().slice(0, 10),
      notes: notes || '',
      salaryRecordId: null,
      createdBy: req.user.name,
      createdAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId,
      action: 'CREATE_EXPENSE',
      entity: 'expense',
      entityId: doc.id,
      details: `Logged ${doc.category}: ${doc.title} (₹${doc.amount})`,
    });
    emitLiveUpdate(req, branchId, 'expense:created');
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('expenses', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Expense not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    await db.deleteOne('expenses', { id: existing.id });
    await logAudit({
      req,
      branchId: existing.branchId,
      action: 'DELETE_EXPENSE',
      entity: 'expense',
      entityId: existing.id,
      details: `Removed expense ${existing.title} (₹${existing.amount})`,
    });
    emitLiveUpdate(req, existing.branchId, 'expense:deleted');
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
