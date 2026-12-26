import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Receipt,
  RotateCcw,
  IndianRupee,
  Calculator,
  CheckCircle2,
  Trash2,
  Download,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import { downloadDailyClosingPdf } from '../lib/exportReports';
import { useAuth } from '../context/AuthContext';
import ReceiptModal3D from '../components/receipt/ReceiptModal3D';

export default function TransactionsPage() {
  const { activeBranchId, writableBranchId, branches, activeBranchObj, user } = useAuth();
  const [bills, setBills] = useState([]);
  const [closings, setClosings] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [attendanceList, setAttendanceList] = useState([]);
  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = yesterdayDate.toISOString().slice(0, 10);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('all'); // 'today' | 'yesterday' | 'all' | 'YYYY-MM-DD'
  const [tab, setTab] = useState('bills'); // 'bills' | 'closing'
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Daily closing form
  const [openingCash, setOpeningCash] = useState('5000');
  const [actualCash, setActualCash] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [closingMsg, setClosingMsg] = useState('');

  const resolvedDateParam =
    dateFilter === 'today' ? todayStr : dateFilter === 'yesterday' ? yesterdayStr : dateFilter === 'all' ? '' : dateFilter;

  const loadAll = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        branchId: activeBranchId,
        status: statusFilter,
        search: search.trim(),
      });
      if (resolvedDateParam) qs.set('date', resolvedDateParam);
      const [b, c, stf, att] = await Promise.all([
        apiRequest(`/bills?${qs.toString()}`),
        apiRequest(`/bills/closings?branchId=${activeBranchId}`),
        apiRequest(`/staff?branchId=${activeBranchId}`),
        apiRequest(`/staff/attendance?branchId=${activeBranchId}`),
      ]);
      setBills(b);
      setClosings(c);
      setStaffList(stf);
      setAttendanceList(att);
    } catch (err) {
      console.error(err);
    }
  }, [activeBranchId, statusFilter, search, resolvedDateParam]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const historySummary = useMemo(() => {
    const valid = bills.filter((b) => b.paymentStatus !== 'Refunded');
    const serviceMap = new Map();
    const chronological = [];
    let totalQty = 0;
    let totalSales = 0;
    for (const b of valid) {
      totalSales += Number(b.totalAmount || 0);
      for (const item of b.items || []) {
        const qty = Number(item.quantity || 1);
        const amt = Number(item.total || Number(item.price || 0) * qty);
        totalQty += qty;
        const key = item.name || 'Service';
        const prev = serviceMap.get(key) || { name: key, qty: 0, revenue: 0 };
        prev.qty += qty;
        prev.revenue += amt;
        serviceMap.set(key, prev);
        chronological.push({
          bill: b,
          billNo: b.billNo,
          date: b.createdAt,
          customerName: b.customerName || 'Walk-in Customer',
          customerPhone: b.customerPhone || '',
          serviceName: key,
          qty,
          amt,
        });
      }
    }
    const breakdown = Array.from(serviceMap.values()).sort((a, b) => b.qty - a.qty);
    return {
      billCount: valid.length,
      totalQty,
      totalSales,
      breakdown,
      chronological,
    };
  }, [bills]);

  const handleOpenReceipt = (bill) => {
    const br = branches.find((b) => b.id === bill.branchId) || activeBranchObj;
    setSelectedReceipt({ bill, branch: br });
  };

  const handleCollectBalance = async (bill) => {
    const amtStr = window.prompt(
      `Collect balance payment for ${bill.billNo} (Pending: ₹${bill.pendingAmount}):`,
      String(bill.pendingAmount)
    );
    if (!amtStr) return;
    const method = window.prompt('Payment Method (Cash, UPI, or Card):', 'UPI') || 'UPI';
    try {
      await apiRequest(`/bills/${bill.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(amtStr), method }),
      });
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRefund = async (bill) => {
    const reason = window.prompt(`Refund / Cancel ${bill.billNo}? Enter reason:`, 'Customer cancellation');
    if (reason === null) return;
    try {
      await apiRequest(`/bills/${bill.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ refundAmount: bill.paidAmount, reason }),
      });
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCloseRegister = async (e) => {
    e.preventDefault();
    setClosingMsg('');
    try {
      const res = await apiRequest('/bills/closings', {
        method: 'POST',
        body: JSON.stringify({
          branchId: writableBranchId,
          openingCash: Number(openingCash || 0),
          actualCash: actualCash === '' ? undefined : Number(actualCash),
          notes: closingNotes,
        }),
      });
      setClosingMsg(
        `Register closed for ${res.date}. Expected: ${formatINR(res.expectedCash)} · Actual: ${formatINR(res.actualCash)} · Variance: ${formatINR(res.variance)}`
      );
      setActualCash('');
      setClosingNotes('');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Bills, Refunds &amp; Daily Cash Closing
          </h1>
          <p className="text-xs text-ivory/65">
            Search receipts, reprint or share on WhatsApp, collect pending dues &amp; reconcile daily cash.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('bills')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              tab === 'bills' ? 'gold-btn' : 'bg-white/5 text-ivory/75 border border-white/10'
            }`}
          >
            Transaction History
          </button>
          <button
            onClick={() => setTab('closing')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              tab === 'closing' ? 'gold-btn' : 'bg-white/5 text-ivory/75 border border-white/10'
            }`}
          >
            Daily Cash Closing
          </button>
        </div>
      </div>

      {tab === 'bills' ? (
        <>
          <div className="glass-panel rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-champagne-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by Bill No, Customer ID, Name, Phone, or Past Service..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-velvet border border-white/15 text-sm text-ivory focus:outline-none focus:border-champagne-400"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-velvet border border-white/15 text-xs font-semibold text-champagne-100"
              >
                <option value="All">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Pending">Pending</option>
                <option value="Refunded">Refunded</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-champagne-400" />
              {[
                { key: 'today', label: 'Today' },
                { key: 'yesterday', label: 'Yesterday' },
                { key: 'all', label: 'All Dates' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setDateFilter(opt.key)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    dateFilter === opt.key
                      ? 'bg-champagne-500/25 border border-champagne-400/60 text-champagne-100'
                      : 'bg-white/5 border border-white/10 text-ivory/70 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <input
                type="date"
                value={resolvedDateParam}
                onChange={(e) => setDateFilter(e.target.value || 'all')}
                className="px-2.5 py-1 rounded-lg bg-velvet border border-white/15 text-[11px] text-champagne-100"
                title="Pick specific date"
              />
              {(search || dateFilter !== 'all' || statusFilter !== 'All') && (
                <button
                  onClick={() => {
                    setSearch('');
                    setDateFilter('all');
                    setStatusFilter('All');
                  }}
                  className="ml-auto text-[11px] text-champagne-300 hover:underline"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Sale & Service History Summary */}
          <div className="glass-panel rounded-2xl p-4 space-y-3 border border-champagne-500/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-champagne-400" />
                <h2 className="font-display text-lg font-bold text-champagne-200">
                  {dateFilter === 'today'
                    ? "Today's Service & Sale History"
                    : dateFilter === 'yesterday'
                    ? "Yesterday's Service & Sale History"
                    : resolvedDateParam
                    ? `Service & Sale History (${resolvedDateParam})`
                    : search.trim()
                    ? `Past Service Lookup: "${search.trim()}"`
                    : 'All Service & Sale History'}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-ivory font-semibold">
                  {historySummary.billCount} Bills
                </span>
                <span className="px-2.5 py-1 rounded-full bg-champagne-500/20 border border-champagne-400/40 text-champagne-100 font-bold">
                  {historySummary.totalQty} Services Done
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold">
                  {formatINR(historySummary.totalSales)}
                </span>
              </div>
            </div>

            {historySummary.breakdown.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {historySummary.breakdown.map((s) => (
                  <button
                    key={s.name}
                    onClick={() => setSearch(s.name)}
                    className="px-3 py-1.5 rounded-xl bg-[#14141a] hover:bg-champagne-500/20 border border-champagne-500/25 text-[11px] text-ivory flex items-center gap-1.5 transition"
                    title="Click to filter bills with this service"
                  >
                    <span className="font-semibold text-champagne-200">{s.name}</span>
                    <span className="text-ivory/65">×{s.qty}</span>
                    <span className="text-emerald-300 font-semibold">{formatINR(s.revenue)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ivory/50">No services recorded for the selected date/filter yet.</p>
            )}

            {search.trim() && historySummary.chronological.length > 0 && (
              <div className="pt-2 border-t border-white/10">
                <p className="text-[11px] uppercase tracking-wider text-champagne-300/80 font-bold mb-2">
                  Past Services Timeline ({historySummary.chronological.length})
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {historySummary.chronological.slice(0, 40).map((row, idx) => (
                    <button
                      key={`${row.billNo}-${idx}`}
                      onClick={() => handleOpenReceipt(row.bill)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs transition"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-champagne-300 font-semibold">{row.billNo}</span>
                        <span className="text-ivory font-medium">{row.serviceName} ×{row.qty}</span>
                        <span className="text-ivory/55 text-[11px]">
                          {row.customerName}
                          {row.customerPhone ? ` · ${row.customerPhone}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 text-[11px]">
                        <span className="text-ivory/55">{formatDateTime(row.date)}</span>
                        <span className="text-emerald-300 font-bold">{formatINR(row.amt)}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            {bills.length === 0 ? (
              <div className="glass-panel rounded-2xl p-8 text-center text-sm text-ivory/55">
                No matching transactions found.
              </div>
            ) : (
              bills.map((bill) => (
                <div
                  key={bill.id}
                  className="glass-card-3d p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-champagne-200">{bill.billNo}</span>
                      {bill.customerCode && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-champagne-500/15 border border-champagne-400/30 text-champagne-200 font-semibold">
                          {bill.customerCode}
                        </span>
                      )}
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/10 text-ivory/75">
                        {bill.branchId}
                      </span>
                      <span
                        className={`text-[10px] uppercase px-2 py-0.5 rounded-full font-bold ${
                          bill.paymentStatus === 'Paid'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : bill.paymentStatus === 'Refunded'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {bill.paymentStatus}
                      </span>
                    </div>
                    <p className="text-xs text-ivory/80">
                      {bill.customerName || 'Walk-in Customer'}
                      {bill.customerPhone ? ` · ${bill.customerPhone}` : ''} ·{' '}
                      <span className="text-ivory/55">{formatDateTime(bill.createdAt)}</span>
                    </p>
                    <p className="text-[11px] text-ivory/55 truncate">
                      {(bill.items || []).map((i) => `${i.name} (×${i.quantity})`).join(', ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="text-right mr-2">
                      <p className="font-display text-xl font-bold text-champagne-200">
                        {formatINR(bill.totalAmount)}
                      </p>
                      <p className="text-[11px] text-ivory/60">
                        {bill.paymentMethod}
                        {Number(bill.pendingAmount) > 0 ? ` · Due ${formatINR(bill.pendingAmount)}` : ''}
                      </p>
                    </div>

                    <button
                      onClick={() => handleOpenReceipt(bill)}
                      className="px-3 py-2 rounded-xl bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/40 text-champagne-100 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Receipt className="w-3.5 h-3.5" /> Receipt / Share
                    </button>

                    {Number(bill.pendingAmount) > 0 && bill.paymentStatus !== 'Refunded' && (
                      <button
                        onClick={() => handleCollectBalance(bill)}
                        className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center gap-1"
                      >
                        <IndianRupee className="w-3.5 h-3.5" /> Collect Due
                      </button>
                    )}

                    {bill.paymentStatus !== 'Refunded' && (
                      <button
                        onClick={() => handleRefund(bill)}
                        className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-semibold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Refund
                      </button>
                    )}

                    {user?.role === 'superadmin' && (
                      <button
                        onClick={async () => {
                          if (!window.confirm(`Permanently delete transaction ${bill.billNo}?`)) return;
                          try {
                            await apiRequest(`/bills/${bill.id}`, { method: 'DELETE' });
                            loadAll();
                          } catch (err) {
                            alert(err.message);
                          }
                        }}
                        className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/25 border border-rose-400/30 text-rose-300"
                        title="Delete Transaction (Super Admin)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleCloseRegister} className="lg:col-span-5 glass-panel rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-champagne-400" />
              <h2 className="font-display text-xl font-bold text-ivory">
                Reconcile Daily Cash Register ({writableBranchId})
              </h2>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-ivory/70 mb-1">Opening Cash in Drawer (₹)</label>
                <input
                  type="number"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Actual Cash Counted (₹, leave blank for exact match)</label>
                <input
                  type="number"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  placeholder="Counted cash amount"
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Closing Notes</label>
                <input
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="Shift handover notes"
                  className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              {closingMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{closingMsg}</span>
                </div>
              )}
              <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
                Submit Daily Cash Closing
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 glass-panel rounded-3xl p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-ivory">Recent Closing Reports</h3>
            {closings.length === 0 ? (
              <p className="text-xs text-ivory/55 py-6 text-center">No cash register closings recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {closings.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-champagne-200">
                      <span>{c.date} · {c.branchId}</span>
                      <div className="flex items-center gap-2">
                        <span>Expected: {formatINR(c.expectedCash)} | Actual: {formatINR(c.actualCash)}</span>
                        <button
                          onClick={() =>
                            downloadDailyClosingPdf({
                              closing: c,
                              bills: bills.filter((b) => b.branchId === c.branchId),
                              staff: staffList.filter((s) => s.branchId === c.branchId),
                              attendance: attendanceList.filter((a) => a.branchId === c.branchId),
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/35 text-champagne-100 text-[10px] font-bold flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" /> Closing PDF
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 text-ivory/65">
                      <span>Cash Sales: {formatINR(c.cashSales)}</span>
                      <span>UPI: {formatINR(c.upiSales)}</span>
                      <span>Card: {formatINR(c.cardSales)}</span>
                      <span>Cash Expenses: {formatINR(c.cashExpenses)}</span>
                      <span className={c.variance === 0 ? 'text-emerald-300' : 'text-amber-300'}>
                        Variance: {formatINR(c.variance)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedReceipt && (
        <ReceiptModal3D
          bill={selectedReceipt.bill}
          branch={selectedReceipt.branch}
          onClose={() => setSelectedReceipt(null)}
          onUpdated={() => loadAll()}
        />
      )}
    </div>
  );
}
