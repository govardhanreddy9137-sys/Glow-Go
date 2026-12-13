import React, { useCallback, useEffect, useState } from 'react';
import { Wallet, Plus, Trash2, TrendingUp } from 'lucide-react';
import { apiRequest, formatINR } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Donut3DScene, Tilt3DCard } from '../components/3d/StudioScene3D';

export default function ExpensesProfitPage() {
  const { activeBranchId, writableBranchId } = useAuth();
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [catFilter, setCatFilter] = useState('All');

  const [form, setForm] = useState({
    category: 'Shop rent',
    title: '',
    amount: '',
    paymentMethod: 'UPI',
    date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [expRes, anaRes] = await Promise.all([
        apiRequest(`/expenses?branchId=${activeBranchId}&category=${encodeURIComponent(catFilter)}`),
        apiRequest(`/analytics?branchId=${activeBranchId}`),
      ]);
      setExpenses(expRes.expenses || []);
      setCategories(expRes.categories || []);
      setAnalytics(anaRes);
    } catch (err) {
      console.error(err);
    }
  }, [activeBranchId, catFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddExpense = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...form, branchId: writableBranchId }),
      });
      setForm({
        category: form.category,
        title: '',
        amount: '',
        paymentMethod: 'UPI',
        date: new Date().toISOString().slice(0, 10),
        notes: '',
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this expense entry?')) return;
    try {
      await apiRequest(`/expenses/${id}`, { method: 'DELETE' });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const s = analytics?.summary || {};

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
          Expense &amp; Net Operating Profit
        </h1>
        <p className="text-xs text-ivory/65 mt-1">
          Net Sales = Gross Sales − Discounts − Refunds · Net Operating Profit = Net Sales − Operating Expenses (Taxes held separately).
        </p>
      </div>

      {/* P&L Formula Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Tilt3DCard className="p-4">
          <p className="text-xs text-ivory/60">Gross Sales</p>
          <p className="font-display text-2xl font-bold text-ivory mt-1">{formatINR(s.grossSales)}</p>
          <p className="text-[11px] text-ivory/50 mt-1">
            Discounts: {formatINR(s.totalDiscounts)} · Refunds: {formatINR(s.totalRefunds)}
          </p>
        </Tilt3DCard>
        <Tilt3DCard className="p-4">
          <p className="text-xs text-ivory/60">Net Sales</p>
          <p className="font-display text-2xl font-bold text-champagne-200 mt-1">{formatINR(s.netSales)}</p>
          <p className="text-[11px] text-ivory/50 mt-1">Tax Collected (Liability): {formatINR(s.taxCollected)}</p>
        </Tilt3DCard>
        <Tilt3DCard className="p-4">
          <p className="text-xs text-ivory/60">Total Operating Expenses</p>
          <p className="font-display text-2xl font-bold text-rose-300 mt-1">{formatINR(s.totalExpenses)}</p>
          <p className="text-[11px] text-ivory/50 mt-1">Includes Staff Salaries: {formatINR(s.salaryExpenses)}</p>
        </Tilt3DCard>
        <Tilt3DCard className="p-4">
          <p className="text-xs text-ivory/60">Net Operating Profit</p>
          <p className={`font-display text-2xl font-bold mt-1 ${Number(s.netOperatingProfit) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {formatINR(s.netOperatingProfit)}
          </p>
          <p className="text-[11px] text-emerald-300/75 mt-1 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> Net Sales − Operating Expenses
          </p>
        </Tilt3DCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Add Expense + 3D Breakdown */}
        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleAddExpense} className="glass-panel rounded-3xl p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 pb-2 border-b border-white/10">
              <Plus className="w-4 h-4 text-champagne-400" />
              <h2 className="font-display text-lg font-bold text-ivory">
                Record Expense ({writableBranchId})
              </h2>
            </div>

            <div>
              <label className="block text-ivory/70 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-ivory/70 mb-1">Expense Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Electricity Bill / Facial Kits"
                className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-ivory/70 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Date</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-ivory/70 mb-1">Payment Mode</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Notes</label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional"
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
            </div>

            <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
              Save Expense
            </button>
          </form>

          <div className="glass-panel rounded-3xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-blush-200">3D Expense Category Chart</h3>
            <Donut3DScene data={s.expenseByCategory || []} />
          </div>
        </div>

        {/* Expense Ledger */}
        <div className="lg:col-span-7 glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-ivory flex items-center gap-2">
              <Wallet className="w-5 h-5 text-champagne-400" /> Expense Ledger
            </h2>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-velvet border border-white/15 text-xs text-ivory"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-blush-400/15 text-blush-200 text-[10px]">
                      {exp.category}
                    </span>
                    <span className="text-[10px] text-ivory/50">{exp.date} · {exp.branchId}</span>
                  </div>
                  <p className="font-semibold text-sm text-ivory mt-1 truncate">{exp.title}</p>
                  {exp.notes && <p className="text-[11px] text-ivory/55">{exp.notes}</p>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="font-bold text-sm text-rose-300">{formatINR(exp.amount)}</p>
                    <p className="text-[10px] text-ivory/50">{exp.paymentMethod}</p>
                  </div>
                  <button
                    onClick={() => handleDelete(exp.id)}
                    className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-ivory/60 hover:text-rose-300"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
