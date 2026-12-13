import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';
import { requireAuth, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

function emitLiveUpdate(req, branchId, type) {
  const io = req.app.get('io');
  if (io) {
    io.emit('studio:update', { branchId, type, timestamp: new Date().toISOString() });
  }
}

// Staff list + performance stats
router.get('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    const staff = await db.find('staff', filter);
    const bills = await db.find('bills', filter);
    const attendance = await db.find('attendance', filter);
    const today = new Date().toISOString().slice(0, 10);

    const enriched = staff.map((s) => {
      const handledBills = bills.filter((b) => b.staffName === s.name || b.staffId === s.id);
      const revenueGenerated = handledBills
        .filter((b) => b.paymentStatus !== 'Refunded')
        .reduce((sum, b) => sum + Number(b.paidAmount || 0), 0);
      const commissionPercent = Number(s.commissionPercent ?? ((s.designation || '').toLowerCase().includes('bridal') ? 10 : 5));
      const commissionEarned = Math.round((revenueGenerated * commissionPercent) / 100);
      const todayAtt = attendance.find((a) => a.staffId === s.id && a.date === today);
      return {
        ...s,
        commissionPercent,
        commissionEarned,
        billsHandled: handledBills.length,
        revenueGenerated,
        todayAttendance: todayAtt || null,
      };
    });

    return res.json(enriched);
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
    const { name, designation, phone, monthlySalary, commissionPercent, joiningDate, employeeId } = req.body;
    if (!name || !designation) {
      return res.status(400).json({ error: 'Staff name and role/designation are required' });
    }
    const branch = await db.findOne('branches', { id: branchId });
    const count = await db.count('staff', { branchId });
    const doc = await db.insert('staff', {
      id: uuid(),
      branchId,
      employeeId: (employeeId || '').trim() || `GG${branch?.code?.[0] || 'S'}-${String(count + 1).padStart(2, '0')}`,
      name: name.trim(),
      designation: designation.trim(),
      phone: (phone || '').trim(),
      monthlySalary: Number(monthlySalary || 15000),
      commissionPercent: Number(commissionPercent ?? 5),
      joiningDate: joiningDate || new Date().toISOString().slice(0, 10),
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId,
      action: 'CREATE',
      entity: 'staff',
      entityId: doc.id,
      details: `Added staff ${doc.name} (${doc.designation})`,
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('staff', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const updates = {};
    const allowed = ['employeeId', 'name', 'designation', 'phone', 'monthlySalary', 'commissionPercent', 'joiningDate', 'isActive'];
    if (req.user.role === 'superadmin') allowed.push('branchId');
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        updates[k] = ['monthlySalary', 'commissionPercent'].includes(k) ? Number(req.body[k]) : req.body[k];
      }
    }
    const updated = await db.updateOne('staff', { id: existing.id }, updates);
    await logAudit({
      req,
      branchId: updated.branchId,
      action: 'UPDATE',
      entity: 'staff',
      entityId: existing.id,
      details: `Updated worker ${updated.name} (${updated.designation})`,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('staff', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    await db.deleteOne('staff', { id: existing.id });
    await logAudit({
      req,
      branchId: existing.branchId,
      action: 'DELETE',
      entity: 'staff',
      entityId: existing.id,
      details: `Removed worker ${existing.name}`,
    });
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Attendance
router.get('/attendance', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    let records = await db.find('attendance', filter, (a, b) => b.date.localeCompare(a.date));
    if (req.query.date) {
      records = records.filter((r) => r.date === req.query.date);
    }
    return res.json(records);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/attendance', requireAuth, async (req, res) => {
  try {
    const { staffId, date, status, checkIn, checkOut, isLate, overtimeHours, notes } = req.body;
    const member = await db.findOne('staff', { id: staffId });
    if (!member) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, member.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const existing = await db.findOne('attendance', { staffId, date: targetDate });
    const payload = {
      branchId: member.branchId,
      staffId,
      date: targetDate,
      status: status || 'Present',
      checkIn: checkIn ?? (status === 'Leave' || status === 'Absent' ? '' : new Date().toTimeString().slice(0, 5)),
      checkOut: checkOut ?? '',
      isLate: Boolean(isLate),
      overtimeHours: Number(overtimeHours || 0),
      notes: notes || '',
    };
    let record;
    if (existing) {
      record = await db.updateOne('attendance', { id: existing.id }, payload);
    } else {
      record = await db.insert('attendance', { id: uuid(), ...payload });
    }
    return res.json(record);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Salaries list & pay (auto-creates expense!)
router.get('/salaries', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    const salaries = await db.find('salaries', filter, (a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));
    return res.json(salaries);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/salaries/pay', requireAuth, async (req, res) => {
  try {
    const { staffId, month, workingDays = 26, presentDays = 26, leaveDays = 0, lateCount = 0, overtimeHours = 0, bonus = 0, deductions = 0, paymentMethod = 'UPI' } = req.body;
    const member = await db.findOne('staff', { id: staffId });
    if (!member) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, member.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const targetMonth = month || new Date().toISOString().slice(0, 7);
    const baseSalary = Number(member.monthlySalary || 0);
    const dailyRate = baseSalary / Math.max(1, Number(workingDays));
    const leaveDeduction = Math.round(Number(leaveDays) * dailyRate);
    const overtimePay = Math.round(Number(overtimeHours) * (dailyRate / 8) * 1.5);
    const totalDeductions = leaveDeduction + Number(deductions || 0);
    const netSalary = Math.max(0, Math.round(baseSalary + overtimePay + Number(bonus || 0) - totalDeductions));

    const salaryId = uuid();
    const expenseId = uuid();
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    const salaryDoc = await db.insert('salaries', {
      id: salaryId,
      branchId: member.branchId,
      staffId: member.id,
      staffName: member.name,
      month: targetMonth,
      baseSalary,
      workingDays: Number(workingDays),
      presentDays: Number(presentDays),
      leaveDays: Number(leaveDays),
      lateCount: Number(lateCount),
      overtimeHours: Number(overtimeHours),
      overtimePay,
      deductions: totalDeductions,
      netSalary,
      status: 'Paid',
      paidAt: now,
      paymentMethod,
      expenseId,
    });

    // Automatically record into branch expenses
    await db.insert('expenses', {
      id: expenseId,
      branchId: member.branchId,
      category: 'Staff salaries',
      title: `Salary Paid: ${member.name} (${targetMonth})`,
      amount: netSalary,
      paymentMethod,
      date: today,
      notes: `Auto-synced from Payroll (${presentDays}/${workingDays} days, OT ${overtimeHours}h)`,
      salaryRecordId: salaryId,
      createdBy: req.user.name,
      createdAt: now,
    });

    await logAudit({
      req,
      branchId: member.branchId,
      action: 'PAY_SALARY',
      entity: 'salary',
      entityId: salaryId,
      details: `Paid ₹${netSalary} salary to ${member.name} for ${targetMonth} (auto-logged to Expenses)`,
    });
    emitLiveUpdate(req, member.branchId, 'salary:paid');

    return res.status(201).json(salaryDoc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
