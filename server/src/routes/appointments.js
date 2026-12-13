import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';
import { requireAuth, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

function emitLiveUpdate(req, branchId, type, payload = {}) {
  const io = req.app.get('io');
  if (io) {
    io.emit('studio:update', { branchId, type, timestamp: new Date().toISOString(), ...payload });
  }
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const scope = resolveBranchScope(req, { allowAll: true });
    const filter = scope === 'all' ? {} : { branchId: scope };
    let list = await db.find('appointments', filter, (a, b) => {
      const da = `${a.date || ''} ${a.timeSlot || ''}`;
      const dbStr = `${b.date || ''} ${b.timeSlot || ''}`;
      return da.localeCompare(dbStr);
    });
    if (req.query.date) {
      list = list.filter((a) => a.date === req.query.date);
    }
    if (req.query.status && req.query.status !== 'All') {
      list = list.filter((a) => a.status === req.query.status);
    }
    return res.json(list);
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
    const branch = await db.findOne('branches', { id: branchId });
    if (branch && branch.isActive === false) {
      return res.status(403).json({ error: `${branch.shortName} branch is currently shut down.` });
    }

    const {
      customerName = 'Walk-in Guest',
      customerPhone = '',
      date,
      timeSlot = '11:00',
      station = 'Bridal Suite',
      staffId = '',
      staffName = '',
      services = [],
      advancePaid = 0,
      status = 'Scheduled',
      notes = '',
    } = req.body;

    if (!date) {
      return res.status(400).json({ error: 'Appointment date is required' });
    }

    const normalizedServices = (services || []).map((s) => ({
      serviceId: s.serviceId || s.id,
      name: s.name,
      category: s.category || 'Makeup Services',
      itemType: s.itemType || 'service',
      price: Number(s.price || 0),
      quantity: Math.max(1, Number(s.quantity || 1)),
    }));
    const estimatedTotal = normalizedServices.reduce((sum, s) => sum + s.price * s.quantity, 0);
    const count = await db.count('appointments', { branchId });
    const bookingCode = `BK-${branch?.code || 'GG'}-${String(count + 101).padStart(4, '0')}`;

    const doc = await db.insert('appointments', {
      id: uuid(),
      branchId,
      bookingCode,
      customerName: (customerName || 'Walk-in Guest').trim(),
      customerPhone: (customerPhone || '').trim(),
      date,
      timeSlot,
      station,
      staffId,
      staffName,
      services: normalizedServices,
      estimatedTotal,
      advancePaid: Math.max(0, Number(advancePaid || 0)),
      status,
      notes,
      checkedInAt: status === 'In Chair' ? new Date().toISOString() : null,
      completedBillId: null,
      createdBy: req.user.name,
      createdAt: new Date().toISOString(),
    });

    await logAudit({
      req,
      branchId,
      action: 'CREATE_BOOKING',
      entity: 'appointment',
      entityId: doc.id,
      details: `Booked ${doc.bookingCode} (${doc.station}) for ${doc.date} ${doc.timeSlot}`,
    });
    emitLiveUpdate(req, branchId, 'appointment:created', {
      title: `New Booking ${doc.bookingCode}`,
      message: `${doc.customerName} · ${doc.station} (${doc.date} ${doc.timeSlot})`,
    });

    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/status', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('appointments', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Booking not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const { status, completedBillId } = req.body;
    const updates = { status };
    if (status === 'In Chair' && !existing.checkedInAt) {
      updates.checkedInAt = new Date().toISOString();
    }
    if (completedBillId) {
      updates.completedBillId = completedBillId;
    }
    const updated = await db.updateOne('appointments', { id: existing.id }, updates);
    await logAudit({
      req,
      branchId: existing.branchId,
      action: 'UPDATE_BOOKING',
      entity: 'appointment',
      entityId: existing.id,
      details: `${existing.bookingCode} moved to ${status}`,
    });
    emitLiveUpdate(req, existing.branchId, 'appointment:updated', {
      title: `Booking ${existing.bookingCode}`,
      message: `Status changed to ${status}`,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('appointments', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Booking not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    await db.deleteOne('appointments', { id: existing.id });
    emitLiveUpdate(req, existing.branchId, 'appointment:deleted');
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
