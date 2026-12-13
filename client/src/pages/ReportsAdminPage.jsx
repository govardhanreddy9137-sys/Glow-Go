import React, { useCallback, useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, ShieldCheck, Database, History, KeyRound, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatDateTime, formatINR, getToken } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { exportExcelWorkbook, exportFinancialPdfReport } from '../lib/exportReports';

export default function ReportsAdminPage() {
  const { activeBranchId, user, branches } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [bills, setBills] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [staff, setStaff] = useState([]);
  const [logs, setLogs] = useState([]);
  const [dbMode, setDbMode] = useState('');
  const [backups, setBackups] = useState([]);
  const [portalUsers, setPortalUsers] = useState([]);
  const [pwMsg, setPwMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [ana, b, e, s, l, st] = await Promise.all([
        apiRequest(`/analytics?branchId=${activeBranchId}`),
        apiRequest(`/bills?branchId=${activeBranchId}`),
        apiRequest(`/expenses?branchId=${activeBranchId}`),
        apiRequest(`/staff?branchId=${activeBranchId}`),
        apiRequest(`/admin/audit-logs?branchId=${activeBranchId}`),
        apiRequest('/admin/settings'),
      ]);
      setAnalytics(ana);
      setBills(b);
      setExpenses(e.expenses || []);
      setStaff(s);
      setLogs(l);
      setDbMode(st.dbMode || 'json');
      setBackups(st.backups || []);
      if (user?.role === 'superadmin') {
        const uList = await apiRequest('/admin/users');
        setPortalUsers(uList);
      }
    } catch (err) {
      console.error(err);
    }
  }, [activeBranchId, user?.role]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const branchLabel =
    activeBranchId === 'all'
      ? 'All Branches Combined'
      : branches.find((b) => b.id === activeBranchId)?.shortName || activeBranchId;

  const handleBackupDownload = async () => {
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error('Backup failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `glow-and-go-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Financial Reports, Audit Logs &amp; Backups
          </h1>
          <p className="text-xs text-ivory/65">
            Scope: <strong className="text-champagne-200">{branchLabel}</strong> · Storage Mode: <span className="uppercase">{dbMode}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              exportFinancialPdfReport({
                branchLabel,
                summary: analytics?.summary || {},
                bills,
                expenses,
              })
            }
            className="gold-btn px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" /> Export PDF Report
          </button>
          <button
            onClick={() =>
              exportExcelWorkbook({
                branchLabel,
                bills,
                expenses,
                staff,
              })
            }
            className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel (.xlsx)
          </button>
          {user?.role === 'superadmin' && (
            <button
              onClick={handleBackupDownload}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-champagne-400/35 text-champagne-100 text-xs font-bold flex items-center gap-1.5"
            >
              <Database className="w-4 h-4" /> JSON Backup
            </button>
          )}
        </div>
      </div>

      {/* Tax & Financial Summary */}
      {analytics?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-ivory/60">Net Sales</p>
            <p className="font-display text-2xl font-bold text-champagne-200 mt-1">
              {formatINR(analytics.summary.netSales)}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-ivory/60">GST Collected (Tax Liability)</p>
            <p className="font-display text-2xl font-bold text-blush-200 mt-1">
              {formatINR(analytics.summary.taxCollected)}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-ivory/60">Operating Expenses</p>
            <p className="font-display text-2xl font-bold text-rose-300 mt-1">
              {formatINR(analytics.summary.totalExpenses)}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-ivory/60">Net Operating Profit</p>
            <p className="font-display text-2xl font-bold text-emerald-300 mt-1">
              {formatINR(analytics.summary.netOperatingProfit)}
            </p>
          </div>
        </div>
      )}

      {/* Super Admin Password Management */}
      {user?.role === 'superadmin' && portalUsers.length > 0 && (
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-ivory flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-champagne-400" /> Account &amp; Password Management
            </h2>
            <span className="text-[10px] uppercase tracking-wider text-champagne-300">Super Admin Only</span>
          </div>
          {pwMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {pwMsg}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {portalUsers.map((u) => (
              <div key={u.id} className="p-3.5 rounded-2xl bg-[#14141a] border border-champagne-500/20 flex flex-col justify-between gap-3">
                <div>
                  <p className="font-bold text-champagne-200">{u.name}</p>
                  <p className="text-[11px] text-ivory/65">{u.email}</p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-white/10 text-[10px] uppercase text-ivory/75">
                    {u.role === 'superadmin' ? 'Super Admin' : `${u.branchId} Admin`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={async () => {
                      const nextName = window.prompt('Enter display name:', u.name);
                      if (nextName === null) return;
                      const nextEmail = window.prompt('Enter login email:', u.email);
                      if (nextEmail === null) return;
                      try {
                        const updated = await apiRequest(`/admin/users/${u.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ name: nextName, email: nextEmail }),
                        });
                        setPortalUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
                        setPwMsg(`Updated account: ${updated.name} (${updated.email}).`);
                        setTimeout(() => setPwMsg(''), 4000);
                      } catch (err) {
                        alert(err.message);
                      }
                    }}
                    className="py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-ivory font-semibold transition"
                  >
                    Edit Name / Email
                  </button>
                  <button
                    onClick={async () => {
                      const nextPw = window.prompt(`Enter new password for ${u.email} (min 6 characters):`, '');
                      if (!nextPw) return;
                      try {
                        await apiRequest(`/admin/users/${u.id}/password`, {
                          method: 'PATCH',
                          body: JSON.stringify({ newPassword: nextPw }),
                        });
                        setPwMsg(`Password updated for ${u.email}.`);
                        setTimeout(() => setPwMsg(''), 4000);
                      } catch (err) {
                        alert(err.message);
                      }
                    }}
                    className="py-2 rounded-xl bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/35 text-champagne-100 font-semibold flex items-center justify-center gap-1 transition"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Password
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Automated Daily Backups */}
      {backups.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 text-xs space-y-2">
          <p className="font-bold text-champagne-200 uppercase tracking-wider">
            Automated Daily Backup Snapshots (server/backups/)
          </p>
          <div className="flex flex-wrap gap-2">
            {backups.map((file) => (
              <span key={file} className="px-3 py-1 rounded-xl bg-[#14141a] border border-champagne-500/25 text-ivory/80">
                {file}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Audit Logs */}
      <div className="glass-panel rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-ivory flex items-center gap-2">
            <History className="w-5 h-5 text-champagne-400" /> Security &amp; Activity Audit Logs
          </h2>
          <span className="text-[11px] text-emerald-300 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Role-Protected
          </span>
        </div>
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {logs.map((log) => (
            <div key={log.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-champagne-500/15 text-champagne-200 font-bold text-[10px] mr-2">
                  {log.action}
                </span>
                <span className="font-semibold text-ivory">{log.details}</span>
                <p className="text-[11px] text-ivory/55 mt-0.5">
                  By {log.userName} ({log.userRole}) · Scope: {log.branchId}
                </p>
              </div>
              <span className="text-[11px] text-ivory/50 shrink-0">{formatDateTime(log.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
