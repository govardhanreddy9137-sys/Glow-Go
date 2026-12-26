import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import crypto from 'crypto';
import { db } from '../config/db.js';
import { requireAuth, requireSuperAdmin, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

function emitLiveUpdate(req, branchId, type, payload = {}) {
  const io = req.app.get('io');
  if (io) {
    io.emit('studio:update', { branchId, type, timestamp: new Date().toISOString(), ...payload });
  }
}

// Public shareable receipt endpoint (no login required, validated by shareToken)
router.get('/public/:billNo', async (req, res) => {
  try {
    const bill = await db.findOne('bills', { billNo: req.params.billNo });
    if (!bill) return res.status(404).json({ error: 'Receipt not found' });
    const token = req.query.t;
    if (bill.shareToken && token && bill.shareToken !== token) {
      return res.status(403).json({ error: 'Invalid receipt share link' });
    }
    const branch = await db.findOne('branches', { id: bill.branchId });
    return res.json({ bill, branch });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// List bills
router.get('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    const [rawBills, customers] = await Promise.all([
      db.find('bills', filter, (a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
      db.find('customers', filter),
    ]);
    const custMap = new Map(customers.map((c) => [c.id, c]));
    let bills = rawBills.map((b) => {
      const cust = b.customerId ? custMap.get(b.customerId) : null;
      return cust ? { ...b, customerCode: cust.customerCode || '' } : b;
    });
    const { search, status, paymentMethod, date } = req.query;
    if (status && status !== 'All') {
      bills = bills.filter((b) => b.paymentStatus === status);
    }
    if (paymentMethod && paymentMethod !== 'All') {
      bills = bills.filter((b) => b.paymentMethod === paymentMethod);
    }
    if (date) {
      bills = bills.filter((b) => (b.createdAt || '').slice(0, 10) === date);
    }
    if (search) {
      const q = search.trim().toLowerCase();
      bills = bills.filter(
        (b) =>
          (b.billNo || '').toLowerCase().includes(q) ||
          (b.id || '').toLowerCase().includes(q) ||
          (b.customerId || '').toLowerCase().includes(q) ||
          (b.customerCode || '').toLowerCase().includes(q) ||
          (b.customerName || '').toLowerCase().includes(q) ||
          (b.customerPhone || '').toLowerCase().includes(q) ||
          (b.items || []).some((i) => (i.name || '').toLowerCase().includes(q))
      );
    }
    return res.json(bills);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Daily Cash Closings
router.get('/closings', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    const closings = await db.find('dailyClosings', filter, (a, b) => new Date(b.closedAt) - new Date(a.closedAt));
    return res.json(closings);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/closings', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: false });
    if (!ensureBranchAccess(req, branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const { date, openingCash, actualCash, notes } = req.body;
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const branchBills = (await db.find('bills', { branchId }))
      .filter((b) => (b.createdAt || '').slice(0, 10) === targetDate && b.paymentStatus !== 'Refunded');
    const branchExpenses = (await db.find('expenses', { branchId }))
      .filter((e) => e.date === targetDate && e.paymentMethod === 'Cash');

    let cashSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    for (const bill of branchBills) {
      if (bill.paymentMethod === 'Cash') cashSales += Number(bill.paidAmount || 0);
      else if (bill.paymentMethod === 'UPI') upiSales += Number(bill.paidAmount || 0);
      else if (bill.paymentMethod === 'Card') cardSales += Number(bill.paidAmount || 0);
      else {
        cashSales += Number(bill.paidAmount || 0);
      }
    }
    const cashExpenses = branchExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const open = Number(openingCash || 0);
    const expectedCash = open + cashSales - cashExpenses;
    const actual = Number(actualCash ?? expectedCash);
    const variance = actual - expectedCash;

    const doc = await db.insert('dailyClosings', {
      id: uuid(),
      branchId,
      date: targetDate,
      openingCash: open,
      cashSales,
      upiSales,
      cardSales,
      cashExpenses,
      expectedCash,
      actualCash: actual,
      variance,
      notes: notes || '',
      closedBy: req.user.name,
      closedAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId,
      action: 'CLOSE_REGISTER',
      entity: 'dailyClosing',
      entityId: doc.id,
      details: `Closed ${targetDate} cash register (Expected ₹${expectedCash}, Actual ₹${actual})`,
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Create bill (Customer details are 100% OPTIONAL - Walk-in by default)
router.post('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: false });
    if (!ensureBranchAccess(req, branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const {
      items = [],
      customerId = null,
      customerName = '',
      customerPhone = '',
      customerBirthday = '',
      customerAnniversary = '',
      discountType = 'fixed',
      discountValue = 0,
      discountAuthorizedBy = '',
      gstRate = 0,
      paymentMethod = 'UPI',
      paidAmount,
      staffId = '',
      staffName = '',
      appointmentId = null,
      voucherCode = '',
      notes = '',
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Select at least one service or product to bill' });
    }

    const branch = await db.findOne('branches', { id: branchId });
    if (!branch) return res.status(404).json({ error: 'Branch not found' });
    if (branch.isActive === false) {
      return res.status(403).json({
        error: `${branch.shortName} branch is currently shut down. Reopen the branch before generating bills.`,
      });
    }

    // Compute normalized line items & subtotal
    const normalizedItems = items.map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const price = Math.max(0, Number(item.price || 0));
      const itemDiscount = Math.max(0, Number(item.discount || 0));
      const lineTotal = Math.max(0, price * qty - itemDiscount);
      return {
        serviceId: item.serviceId || item.id || uuid(),
        name: item.name,
        category: item.category || 'General',
        itemType: item.itemType || 'service',
        price,
        quantity: qty,
        discount: itemDiscount,
        lineTotal,
      };
    });

    const subtotal = normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0);
    const rawDiscount = Math.max(0, Number(discountValue || 0));
    const discountAmount = discountType === 'percent'
      ? Math.min(subtotal, Math.round((subtotal * rawDiscount) / 100))
      : Math.min(subtotal, rawDiscount);

    const taxableAmount = Math.max(0, subtotal - discountAmount);
    const effectiveGst = Math.max(0, Number(gstRate || 0));
    const gstAmount = Math.round((taxableAmount * effectiveGst) / 100);
    const grossAfterTax = Math.max(0, taxableAmount + gstAmount);

    // Optional VIP Glow Pass / Voucher redemption
    let voucherRedeemedAmount = 0;
    let appliedVoucherCode = '';
    if (voucherCode && voucherCode.trim()) {
      const v = await db.findOne('vouchers', { code: voucherCode.trim().toUpperCase() });
      if (v && v.status === 'Active' && Number(v.remainingBalance || 0) > 0) {
        voucherRedeemedAmount = Math.min(grossAfterTax, Number(v.remainingBalance));
        appliedVoucherCode = v.code;
        const nextBal = Math.max(0, Number(v.remainingBalance) - voucherRedeemedAmount);
        const nextSessionsUsed = Number(v.sessionsUsed || 0) + 1;
        await db.updateOne('vouchers', { id: v.id }, {
          remainingBalance: nextBal,
          sessionsUsed: nextSessionsUsed,
          status: nextBal === 0 ? 'Redeemed' : 'Active',
        });
      }
    }

    const totalAmount = Math.max(0, grossAfterTax - voucherRedeemedAmount);

    const paid = paidAmount !== undefined && paidAmount !== '' && paidAmount !== null
      ? Math.min(totalAmount, Math.max(0, Number(paidAmount)))
      : totalAmount;
    const pendingAmount = Math.max(0, totalAmount - paid);

    let paymentStatus = 'Paid';
    if (paid === 0 && totalAmount > 0) paymentStatus = 'Pending';
    else if (pendingAmount > 0) paymentStatus = 'Partial';

    // Sequential unique bill number per branch
    const nextCounter = Number(branch.invoiceCounter || 100) + 1;
    await db.updateOne('branches', { id: branchId }, { invoiceCounter: nextCounter });
    const billNo = `${branch.invoicePrefix}-${String(nextCounter).padStart(6, '0')}`;
    const shareToken = crypto.randomBytes(4).toString('hex');

    // Optional customer registration / linking (also saves optional birthday & anniversary)
    const trimmedName = (customerName || '').trim();
    const trimmedPhone = (customerPhone || '').trim();
    const trimmedBirthday = (customerBirthday || '').trim();
    const trimmedAnniversary = (customerAnniversary || '').trim();
    const isWalkIn = !trimmedName && !trimmedPhone && !customerId && !trimmedBirthday && !trimmedAnniversary;

    let linkedCustomerId = customerId;
    if (!isWalkIn && !linkedCustomerId && (trimmedName || trimmedPhone || trimmedBirthday || trimmedAnniversary)) {
      let existingCust = null;
      if (trimmedPhone) {
        existingCust = await db.findOne('customers', { branchId, phone: trimmedPhone });
      }
      if (existingCust) {
        linkedCustomerId = existingCust.id;
        const custUpdates = {};
        if (trimmedName && !existingCust.name) custUpdates.name = trimmedName;
        if (trimmedBirthday) custUpdates.birthday = trimmedBirthday;
        if (trimmedAnniversary) custUpdates.anniversary = trimmedAnniversary;
        if (Object.keys(custUpdates).length > 0) {
          await db.updateOne('customers', { id: existingCust.id }, custUpdates);
        }
      } else {
        const custCount = await db.count('customers', { branchId });
        const newCust = await db.insert('customers', {
          id: uuid(),
          branchId,
          customerCode: `CUS-${branch.code}-${String(custCount + 1).padStart(3, '0')}`,
          name: trimmedName || 'Studio Guest',
          phone: trimmedPhone,
          email: '',
          birthday: trimmedBirthday,
          anniversary: trimmedAnniversary,
          notes: '',
          visitsCount: 0,
          totalSpent: 0,
          lastVisitAt: new Date().toISOString(),
        });
        linkedCustomerId = newCust.id;
      }
    }

    if (linkedCustomerId) {
      const cust = await db.findOne('customers', { id: linkedCustomerId });
      if (cust) {
        const visitUpdates = {
          visitsCount: Number(cust.visitsCount || 0) + 1,
          totalSpent: Number(cust.totalSpent || 0) + paid,
          lastVisitAt: new Date().toISOString(),
        };
        if (trimmedBirthday) visitUpdates.birthday = trimmedBirthday;
        if (trimmedAnniversary) visitUpdates.anniversary = trimmedAnniversary;
        await db.updateOne('customers', { id: linkedCustomerId }, visitUpdates);
      }
    }

    const now = new Date().toISOString();
    const billDoc = await db.insert('bills', {
      id: uuid(),
      billNo,
      shareToken,
      branchId,
      customerId: linkedCustomerId,
      customerName: trimmedName || 'Walk-in Customer',
      customerPhone: trimmedPhone,
      isWalkIn,
      items: normalizedItems,
      subtotal,
      discountType,
      discountValue: rawDiscount,
      discountAmount,
      discountAuthorizedBy,
      gstRate: effectiveGst,
      gstAmount,
      totalAmount,
      paidAmount: paid,
      pendingAmount,
      paymentMethod,
      paymentStatus,
      paymentHistory: paid > 0 ? [{ amount: paid, method: paymentMethod, paidAt: now, note: 'Billing payment' }] : [],
      refundAmount: 0,
      refundReason: '',
      refundedAt: null,
      staffId,
      staffName,
      voucherCode: appliedVoucherCode,
      voucherRedeemedAmount,
      notes,
      whatsappShares: [],
      createdBy: req.user.name,
      createdAt: now,
    });

    // Auto-deduct inventory stock for billed retail products
    const branchInventory = await db.find('inventory', { branchId });
    const lowStockAlerts = [];
    for (const billed of normalizedItems) {
      if (billed.itemType === 'product') {
        const bName = billed.name.toLowerCase();
        const match = branchInventory.find(
          (inv) =>
            inv.name.toLowerCase() === bName ||
            bName.includes(inv.name.toLowerCase()) ||
            inv.name.toLowerCase().includes(bName.split('(')[0].trim())
        );
        if (match) {
          const nextQty = Math.max(0, Number(match.quantity || 0) - Number(billed.quantity || 1));
          await db.updateOne('inventory', { id: match.id }, { quantity: nextQty });
          if (nextQty <= Number(match.reorderLevel || 5)) {
            lowStockAlerts.push(`${match.name} (${nextQty} ${match.unit} left)`);
          }
        }
      }
    }

    // If bill came from an appointment/chair session, mark it Completed
    if (appointmentId) {
      await db.updateOne('appointments', { id: appointmentId }, {
        status: 'Completed',
        completedBillId: billDoc.id,
      });
    }

    await logAudit({
      req,
      branchId,
      action: 'CREATE_BILL',
      entity: 'bill',
      entityId: billDoc.id,
      details: `Generated ${billNo} for ₹${totalAmount} (${paymentMethod}, ${paymentStatus})`,
    });
    emitLiveUpdate(req, branchId, 'bill:created', {
      title: `New Bill ${billNo}`,
      message: `₹${totalAmount} via ${paymentMethod} · ${billDoc.customerName}`,
      lowStockAlerts,
    });

    return res.status(201).json({ bill: billDoc, branch, lowStockAlerts });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Official WhatsApp Business Cloud API sender (auto-falls back if credentials aren't configured)
router.post('/:id/send-whatsapp-api', requireAuth, async (req, res) => {
  try {
    const bill = await db.findOne('bills', { id: req.params.id });
    if (!bill) return res.status(404).json({ error: 'Bill not found' });
    if (!ensureBranchAccess(req, bill.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const token = process.env.WHATSAPP_TOKEN;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneId) {
      return res.json({ configured: false, sent: false, message: 'WhatsApp Cloud API credentials not set yet.' });
    }

    const rawPhone = String(req.body.phone || bill.customerPhone || '').replace(/\D/g, '');
    if (rawPhone.length < 10) {
      return res.status(400).json({ error: 'Valid 10-digit WhatsApp mobile number is required' });
    }
    const to = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const branch = await db.findOne('branches', { id: bill.branchId });
    const reviewUrl = String(branch?.googleReviewUrl || '').trim();
    const textBody = req.body.message || [
      '✨ *GLOW & GO BEAUTY STUDIO*',
      `🏢 Branch: ${branch?.shortName || bill.branchId}`,
      `🧾 Bill No: ${bill.billNo}`,
      `💰 Total: ₹${Number(bill.totalAmount || 0).toLocaleString('en-IN')}`,
      `💳 Payment: ${bill.paymentMethod} (${bill.paymentStatus})`,
      ...(reviewUrl ? ['', '⭐ *Loved our service? Leave us a Google Review:*', reviewUrl] : []),
      '',
      'Thank you for visiting Glow & Go Studio! 💖',
    ].join('\n');

    const apiRes = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: textBody },
      }),
    });
    const apiData = await apiRes.json().catch(() => ({}));
    if (!apiRes.ok) {
      return res.status(502).json({
        configured: true,
        sent: false,
        error: apiData?.error?.message || 'WhatsApp Cloud API rejected message',
      });
    }

    const shares = Array.isArray(bill.whatsappShares) ? [...bill.whatsappShares] : [];
    shares.push({ phone: rawPhone, method: 'whatsapp_cloud_api', sharedAt: new Date().toISOString() });
    const updated = await db.updateOne('bills', { id: bill.id }, {
      whatsappShares: shares,
      customerPhone: bill.customerPhone || rawPhone,
    });
    await logAudit({
      req,
      branchId: bill.branchId,
      action: 'SHARE_RECEIPT',
      entity: 'bill',
      entityId: bill.id,
      details: `Sent receipt ${bill.billNo} via WhatsApp Cloud API to ${to}`,
    });
    return res.json({ configured: true, sent: true, bill: updated, providerResponse: apiData });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Log WhatsApp share attempt (never duplicates revenue)
router.post('/:id/share', requireAuth, async (req, res) => {
  try {
    const bill = await db.findOne('bills', { id: req.params.id });
    if (!bill) return res.status(404).json({ error: 'Bill not found' });
    if (!ensureBranchAccess(req, bill.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const { phone, method } = req.body;
    const shares = Array.isArray(bill.whatsappShares) ? [...bill.whatsappShares] : [];
    shares.push({
      phone: phone || bill.customerPhone || '',
      method: method || 'whatsapp_link',
      sharedAt: new Date().toISOString(),
    });
    const updates = { whatsappShares: shares };
    if (phone && !bill.customerPhone) {
      updates.customerPhone = phone;
    }
    const updated = await db.updateOne('bills', { id: bill.id }, updates);
    await logAudit({
      req,
      branchId: bill.branchId,
      action: 'SHARE_RECEIPT',
      entity: 'bill',
      entityId: bill.id,
      details: `Shared receipt ${bill.billNo} via ${method || 'WhatsApp'}${phone ? ` to ${phone}` : ''}`,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Collect partial/pending payment
router.post('/:id/pay', requireAuth, async (req, res) => {
  try {
    const bill = await db.findOne('bills', { id: req.params.id });
    if (!bill) return res.status(404).json({ error: 'Bill not found' });
    if (!ensureBranchAccess(req, bill.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    if (bill.paymentStatus === 'Refunded') {
      return res.status(400).json({ error: 'Cannot collect payment for a refunded bill' });
    }
    const amount = Number(req.body.amount || 0);
    const method = req.body.method || bill.paymentMethod || 'UPI';
    if (amount <= 0) return res.status(400).json({ error: 'Payment amount must be greater than zero' });

    const newPaid = Math.min(bill.totalAmount, Number(bill.paidAmount || 0) + amount);
    const newPending = Math.max(0, bill.totalAmount - newPaid);
    const newStatus = newPending === 0 ? 'Paid' : 'Partial';
    const history = [...(bill.paymentHistory || []), {
      amount,
      method,
      paidAt: new Date().toISOString(),
      note: req.body.note || 'Balance payment',
    }];

    const updated = await db.updateOne('bills', { id: bill.id }, {
      paidAmount: newPaid,
      pendingAmount: newPending,
      paymentStatus: newStatus,
      paymentHistory: history,
    });
    await logAudit({
      req,
      branchId: bill.branchId,
      action: 'COLLECT_PAYMENT',
      entity: 'bill',
      entityId: bill.id,
      details: `Collected ₹${amount} via ${method} on ${bill.billNo}`,
    });
    emitLiveUpdate(req, bill.branchId, 'bill:paid');
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Refund / Cancel bill
router.post('/:id/refund', requireAuth, async (req, res) => {
  try {
    const bill = await db.findOne('bills', { id: req.params.id });
    if (!bill) return res.status(404).json({ error: 'Bill not found' });
    if (!ensureBranchAccess(req, bill.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const refundAmount = Number(req.body.refundAmount ?? bill.paidAmount ?? bill.totalAmount);
    const reason = req.body.reason || 'Customer requested cancellation';
    const updated = await db.updateOne('bills', { id: bill.id }, {
      paymentStatus: 'Refunded',
      refundAmount: Math.max(0, refundAmount),
      refundReason: reason,
      refundedAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId: bill.branchId,
      action: 'REFUND_BILL',
      entity: 'bill',
      entityId: bill.id,
      details: `Refunded ${bill.billNo} (₹${refundAmount}) - ${reason}`,
    });
    emitLiveUpdate(req, bill.branchId, 'bill:refunded');
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete transaction / bill (Super Admin only)
router.delete('/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const bill = await db.findOne('bills', { id: req.params.id });
    if (!bill) return res.status(404).json({ error: 'Bill not found' });
    await db.deleteOne('bills', { id: bill.id });
    await logAudit({
      req,
      branchId: bill.branchId,
      action: 'DELETE_BILL',
      entity: 'bill',
      entityId: bill.id,
      details: `Super Admin deleted bill ${bill.billNo} (₹${bill.totalAmount})`,
    });
    emitLiveUpdate(req, bill.branchId, 'bill:deleted', {
      title: `Deleted Bill ${bill.billNo}`,
      message: `Removed by Super Admin`,
    });
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
