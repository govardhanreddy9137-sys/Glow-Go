import { Router } from 'express';
import { db } from '../config/db.js';
import { requireAuth, resolveBranchScope } from '../middleware/auth.js';

const router = Router();

function toLocalDateStr(dateInput) {
  const d = new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeBranchMetrics(bills, expenses) {
  const now = new Date();
  const todayStr = toLocalDateStr(now);
  const yestDate = new Date(now);
  yestDate.setDate(now.getDate() - 1);
  const yesterdayStr = toLocalDateStr(yestDate);

  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 6);
  const weekAgoStr = toLocalDateStr(weekAgo);

  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);

  let todayRevenue = 0;
  let yesterdayRevenue = 0;
  let weekRevenue = 0;
  let monthRevenue = 0;
  let yearRevenue = 0;

  let grossSales = 0;
  let totalDiscounts = 0;
  let totalRefunds = 0;
  let taxCollected = 0;
  let totalCollected = 0;
  let totalPending = 0;

  const paymentBreakdown = { Cash: 0, UPI: 0, Card: 0, Split: 0 };
  const serviceStats = {};

  for (const bill of bills) {
    const bDate = toLocalDateStr(bill.createdAt || new Date());
    const subtotal = Number(bill.subtotal || 0);
    const discount = Number(bill.discountAmount || 0);
    const gst = Number(bill.gstAmount || 0);
    const refund = bill.paymentStatus === 'Refunded' ? Number(bill.refundAmount || bill.paidAmount || 0) : 0;
    const netExclTax = Math.max(0, subtotal - discount - refund);
    const collected = bill.paymentStatus === 'Refunded' ? 0 : Number(bill.paidAmount || 0);

    grossSales += subtotal;
    totalDiscounts += discount;
    totalRefunds += refund;
    if (bill.paymentStatus !== 'Refunded') {
      taxCollected += gst;
      totalCollected += collected;
      totalPending += Number(bill.pendingAmount || 0);
      const pm = bill.paymentMethod || 'UPI';
      paymentBreakdown[pm] = (paymentBreakdown[pm] || 0) + collected;

      for (const item of bill.items || []) {
        if (!serviceStats[item.name]) {
          serviceStats[item.name] = {
            name: item.name,
            category: item.category || 'Services',
            count: 0,
            revenue: 0,
          };
        }
        serviceStats[item.name].count += Number(item.quantity || 1);
        serviceStats[item.name].revenue += Number(item.lineTotal || 0);
      }
    }

    if (bDate === todayStr) todayRevenue += netExclTax;
    if (bDate === yesterdayStr) yesterdayRevenue += netExclTax;
    if (bDate >= weekAgoStr) weekRevenue += netExclTax;
    if (bDate.startsWith(monthPrefix)) monthRevenue += netExclTax;
    if (bDate.startsWith(yearPrefix)) yearRevenue += netExclTax;
  }

  // Formula: Net Sales = Gross Sales - Discounts - Refunds
  const netSales = Math.max(0, grossSales - totalDiscounts - totalRefunds);

  let totalExpenses = 0;
  let salaryExpenses = 0;
  const expenseByCategory = {};
  for (const exp of expenses) {
    const amt = Number(exp.amount || 0);
    totalExpenses += amt;
    if (exp.category === 'Staff salaries') {
      salaryExpenses += amt;
    }
    expenseByCategory[exp.category] = (expenseByCategory[exp.category] || 0) + amt;
  }

  // Formula: Net Operating Profit = Net Sales - Operating Expenses
  const netOperatingProfit = netSales - totalExpenses;

  const growthPercent = yesterdayRevenue > 0
    ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)
    : todayRevenue > 0
      ? 100
      : 0;

  // 7-day trend
  const dailyTrend = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const dStr = toLocalDateStr(d);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    const daySales = bills
      .filter((b) => toLocalDateStr(b.createdAt) === dStr && b.paymentStatus !== 'Refunded')
      .reduce((s, b) => s + Math.max(0, Number(b.subtotal || 0) - Number(b.discountAmount || 0)), 0);
    const dayExp = expenses
      .filter((e) => e.date === dStr)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    dailyTrend.push({ date: dStr, label, revenue: daySales, expenses: dayExp, profit: daySales - dayExp });
  }

  const bestSellingServices = Object.values(serviceStats)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return {
    todayRevenue,
    yesterdayRevenue,
    weekRevenue,
    monthRevenue,
    yearRevenue,
    grossSales,
    totalDiscounts,
    totalRefunds,
    netSales,
    taxCollected,
    totalCollected,
    totalPending,
    totalExpenses,
    salaryExpenses,
    netOperatingProfit,
    growthPercent,
    totalBillsCount: bills.length,
    paymentBreakdown: Object.entries(paymentBreakdown)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value })),
    expenseByCategory: Object.entries(expenseByCategory)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    bestSellingServices,
    dailyTrend,
  };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const scope = resolveBranchScope(req, { allowAll: true });
    const allBills = await db.find('bills', {});
    const allExpenses = await db.find('expenses', {});
    const allStaff = await db.find('staff', {});
    const allInventory = await db.find('inventory', {});
    const branches = await db.find('branches', {});

    const scopedBills = scope === 'all' ? allBills : allBills.filter((b) => b.branchId === scope);
    const scopedExpenses = scope === 'all' ? allExpenses : allExpenses.filter((e) => e.branchId === scope);
    const scopedStaff = scope === 'all' ? allStaff : allStaff.filter((s) => s.branchId === scope);
    const scopedInventory = scope === 'all' ? allInventory : allInventory.filter((i) => i.branchId === scope);

    const summary = computeBranchMetrics(scopedBills, scopedExpenses);

    // Branch comparison (for Super Admin or individual view)
    const branchComparison = branches
      .filter((br) => scope === 'all' || br.id === scope)
      .map((br) => {
        const bBills = allBills.filter((b) => b.branchId === br.id);
        const bExp = allExpenses.filter((e) => e.branchId === br.id);
        const m = computeBranchMetrics(bBills, bExp);
        return {
          branchId: br.id,
          name: br.shortName,
          fullName: br.name,
          isActive: br.isActive !== false,
          revenue: m.netSales,
          todayRevenue: m.todayRevenue,
          expenses: m.totalExpenses,
          profit: m.netOperatingProfit,
          billsCount: m.totalBillsCount,
        };
      });

    const lowStockItems = scopedInventory.filter((i) => Number(i.quantity) <= Number(i.reorderLevel));

    return res.json({
      scope,
      summary,
      branchComparison,
      staffCount: scopedStaff.length,
      lowStockCount: lowStockItems.length,
      lowStockItems,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
