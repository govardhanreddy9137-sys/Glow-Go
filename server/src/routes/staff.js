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
        kioskPin: undefined,
        pinSet: Boolean(s.pinSet),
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
    const { name, designation, phone, monthlySalary, commissionPercent, joiningDate, employeeId, kioskPin } = req.body;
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
      kioskPin: kioskPin ? String(kioskPin).trim().slice(0, 6) : '',
      pinSet: Boolean(kioskPin && String(kioskPin).trim().length >= 4),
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
    const allowed = ['employeeId', 'name', 'designation', 'phone', 'monthlySalary', 'commissionPercent', 'kioskPin', 'joiningDate', 'isActive'];
    if (req.user.role === 'superadmin') allowed.push('branchId');
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        if (k === 'kioskPin') {
          const cleanPin = String(req.body.kioskPin || '').trim().slice(0, 6);
          updates.kioskPin = cleanPin;
          updates.pinSet = cleanPin.length >= 4;
        } else {
          updates[k] = ['monthlySalary', 'commissionPercent'].includes(k) ? Number(req.body[k]) : req.body[k];
        }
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

// First-time Worker PIN Generation / Setup
router.post('/kiosk/set-pin', requireAuth, async (req, res) => {
  try {
    const { staffId, pin } = req.body;
    const member = await db.findOne('staff', { id: staffId });
    if (!member) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, member.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const cleanPin = String(pin || '').replace(/\D/g, '');
    if (cleanPin.length < 4 || cleanPin.length > 6) {
      return res.status(400).json({ error: 'PIN must be 4 to 6 digits' });
    }
    await db.updateOne('staff', { id: member.id }, { kioskPin: cleanPin, pinSet: true });
    await logAudit({
      req,
      branchId: member.branchId,
      action: 'KIOSK_SET_PIN',
      entity: 'staff',
      entityId: member.id,
      details: `${member.name} generated their personal attendance PIN`,
    });
    return res.json({ staffId: member.id, name: member.name, pinSet: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Forgot PIN / Reset Worker PIN (returns worker to first-time Generate PIN step)
router.post('/kiosk/reset-pin', requireAuth, async (req, res) => {
  try {
    const { staffId } = req.body;
    const member = await db.findOne('staff', { id: staffId });
    if (!member) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, member.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    await db.updateOne('staff', { id: member.id }, { kioskPin: '', pinSet: false });
    await logAudit({
      req,
      branchId: member.branchId,
      action: 'KIOSK_RESET_PIN',
      entity: 'staff',
      entityId: member.id,
      details: `PIN reset via Forgot PIN for ${member.name}`,
    });
    return res.json({ staffId: member.id, name: member.name, pinSet: false });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Staff PIN Self Check-In / Check-Out / Leave Kiosk
router.post('/kiosk/punch', requireAuth, async (req, res) => {
  try {
    const { staffId, pin, action = 'checkin', notes = '' } = req.body;
    const member = await db.findOne('staff', { id: staffId });
    if (!member) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, member.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    if (!member.pinSet || !member.kioskPin) {
      return res.status(400).json({ error: 'PIN not set yet. Please generate your PIN first.' });
    }
    if (String(pin || '').trim() !== String(member.kioskPin)) {
      return res.status(401).json({ error: 'Incorrect PIN. Please enter the PIN you generated.' });
    }

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 5);
    const isLateNow = now.getHours() > 10 || (now.getHours() === 10 && now.getMinutes() > 0);
    const existing = await db.findOne('attendance', { staffId, date: today });

    let payload;
    if (action === 'leave') {
      payload = {
        branchId: member.branchId,
        staffId,
        date: today,
        status: 'Leave',
        checkIn: '',
        checkOut: '',
        isLate: false,
        overtimeHours: 0,
        notes: notes || 'Kiosk leave request',
      };
    } else if (action === 'checkout') {
      const ot = now.getHours() >= 20 ? Number(((now.getHours() - 20) + now.getMinutes() / 60).toFixed(1)) : 0;
      payload = {
        branchId: member.branchId,
        staffId,
        date: today,
        status: existing?.status === 'Half-Day' ? 'Half-Day' : 'Present',
        checkIn: existing?.checkIn || '09:30',
        checkOut: timeStr,
        isLate: Boolean(existing?.isLate),
        overtimeHours: ot,
        notes: notes || existing?.notes || '',
      };
    } else {
      payload = {
        branchId: member.branchId,
        staffId,
        date: today,
        status: 'Present',
        checkIn: timeStr,
        checkOut: existing?.checkOut || '',
        isLate: isLateNow,
        overtimeHours: Number(existing?.overtimeHours || 0),
        notes: notes || (isLateNow ? `Late check-in at ${timeStr}` : 'Checked in via PIN Kiosk'),
      };
    }

    const record = existing
      ? await db.updateOne('attendance', { id: existing.id }, payload)
      : await db.insert('attendance', { id: uuid(), ...payload });

    await logAudit({
      req,
      branchId: member.branchId,
      action: 'KIOSK_PUNCH',
      entity: 'attendance',
      entityId: record.id,
      details: `${member.name} used PIN Kiosk: ${action.toUpperCase()} (${timeStr})`,
    });
    emitLiveUpdate(req, member.branchId, 'attendance:updated');

    return res.json({ staff: member.name, action, record });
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

// Admin: Clear all attendance records for scoped branch (or all branches for Super Admin)
router.delete('/attendance/clear', requireAuth, async (req, res) => {
  try {
    const scope = resolveBranchScope(req, { allowAll: true });
    const filter = scope === 'all' ? {} : { branchId: scope };
    const existing = await db.find('attendance', filter);
    for (const r of existing) {
      await db.deleteOne('attendance', { id: r.id });
    }
    await logAudit({
      req,
      branchId: scope,
      action: 'CLEAR_ATTENDANCE',
      entity: 'attendance',
      entityId: scope,
      details: `Cleared ${existing.length} attendance record(s) for ${scope}`,
    });
    emitLiveUpdate(req, scope, 'attendance:cleared');
    return res.json({ cleared: existing.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Admin: Save typed monthly attendance counts (Present, Absent, Week-Off, Half-Day, Late, OT)
router.put('/:id/attendance-summary', requireAuth, async (req, res) => {
  try {
    const member = await db.findOne('staff', { id: req.params.id });
    if (!member) return res.status(404).json({ error: 'Staff member not found' });
    if (!ensureBranchAccess(req, member.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const {
      month = new Date().toISOString().slice(0, 7),
      presentDays = 0,
      absentDays = 0,
      weekOffDays = 0,
      halfDays = 0,
      lateCount = 0,
      overtimeHours = 0,
    } = req.body;

    const manualAttendance = {
      month,
      presentDays: Math.max(0, Number(presentDays || 0)),
      absentDays: Math.max(0, Number(absentDays || 0)),
      weekOffDays: Math.max(0, Number(weekOffDays || 0)),
      halfDays: Math.max(0, Number(halfDays || 0)),
      lateCount: Math.max(0, Number(lateCount || 0)),
      overtimeHours: Math.max(0, Number(overtimeHours || 0)),
    };

    const updated = await db.updateOne('staff', { id: member.id }, { manualAttendance });
    await logAudit({
      req,
      branchId: member.branchId,
      action: 'UPDATE_ATTENDANCE_SUMMARY',
      entity: 'staff',
      entityId: member.id,
      details: `Admin updated ${member.name} (${month}): ${manualAttendance.presentDays}P / ${manualAttendance.absentDays}A / ${manualAttendance.weekOffDays}WO / ${manualAttendance.overtimeHours}h OT`,
    });
    emitLiveUpdate(req, member.branchId, 'attendance:updated');
    return res.json({ ...updated, kioskPin: undefined });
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
