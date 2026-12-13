import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';
import { requireAuth, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const scope = resolveBranchScope(req, { allowAll: true });
    const filter = scope === 'all' ? {} : { branchId: scope };
    let list = await db.find('vouchers', filter, (a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (req.query.code) {
      const q = req.query.code.trim().toUpperCase();
      list = list.filter((v) => v.code.toUpperCase() === q);
    }
    return res.json(list);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/lookup/:code', requireAuth, async (req, res) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const voucher = await db.findOne('vouchers', { code });
    if (!voucher) return res.status(404).json({ error: 'Voucher / Glow Pass not found' });
    if (voucher.status !== 'Active' || Number(voucher.remainingBalance || 0) <= 0) {
      return res.status(400).json({ error: 'This pass/voucher has zero balance or is expired' });
    }
    return res.json(voucher);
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
    const {
      title,
      voucherType = 'Glow Pass',
      customerName = 'Studio Guest',
      customerPhone = '',
      totalValue,
      sessionsTotal = 1,
      expiresAt = '',
    } = req.body;

    if (!title || Number(totalValue) <= 0) {
      return res.status(400).json({ error: 'Title and positive amount are required' });
    }
    const branch = await db.findOne('branches', { id: branchId });
    const count = await db.count('vouchers', { branchId });
    const code = `GG-${branch?.code || 'VIP'}-${String(count + 101)}`;

    const doc = await db.insert('vouchers', {
      id: uuid(),
      branchId,
      code,
      title: title.trim(),
      voucherType,
      customerName: (customerName || 'Studio Guest').trim(),
      customerPhone: (customerPhone || '').trim(),
      totalValue: Number(totalValue),
      remainingBalance: Number(totalValue),
      sessionsTotal: Math.max(1, Number(sessionsTotal || 1)),
      sessionsUsed: 0,
      status: 'Active',
      expiresAt: expiresAt || '',
      createdBy: req.user.name,
      createdAt: new Date().toISOString(),
    });

    await logAudit({
      req,
      branchId,
      action: 'CREATE_VOUCHER',
      entity: 'voucher',
      entityId: doc.id,
      details: `Issued ${doc.voucherType} ${doc.code} (₹${doc.totalValue})`,
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
