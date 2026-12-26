import React, { useCallback, useEffect, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  ShieldCheck,
  Database,
  History,
  KeyRound,
  CheckCircle2,
  Building2,
  Plus,
  Edit3,
  Power,
  X,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatINR, getToken } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { exportExcelWorkbook, exportFinancialPdfReport } from '../lib/exportReports';

export default function ReportsAdminPage() {
  const { activeBranchId, user, branches, toggleBranchStatus, refreshSession } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [bills, setBills] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [staff, setStaff] = useState([]);
  const [logs, setLogs] = useState([]);
  const [dbMode, setDbMode] = useState('');
  const [backups, setBackups] = useState([]);
  const [portalUsers, setPortalUsers] = useState([]);
  const [pwMsg, setPwMsg] = useState('');

  // Branch Add / Edit Modal
  const [branchModal, setBranchModal] = useState(null); // null | { mode: 'add' | 'edit', branch?: obj }
  const [brForm, setBrForm] = useState({
    shortName: '',
    code: '',
    address: '',
    phone: '',
    gstin: '',
    googleReviewUrl: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });
  const [brSaving, setBrSaving] = useState(false);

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

  const openAddBranch = () => {
    setBrForm({
      shortName: '',
      code: '',
      address: '',
      phone: '',
      gstin: '',
      googleReviewUrl: '',
      adminName: '',
      adminEmail: '',
      adminPassword: '',
    });
    setBranchModal({ mode: 'add' });
  };

  const openEditBranch = (br) => {
    setBrForm({
      shortName: br.shortName || '',
      code: br.code || '',
      address: br.address || '',
      phone: br.phone || '',
      gstin: br.gstin || '',
      googleReviewUrl: br.googleReviewUrl || '',
      adminName: '',
      adminEmail: '',
      adminPassword: '',
    });
    setBranchModal({ mode: 'edit', branch: br });
  };

  const handleSaveBranch = async (e) => {
    e.preventDefault();
    setBrSaving(true);
    try {
      if (branchModal.mode === 'add') {
        const res = await apiRequest('/admin/branches', {
          method: 'POST',
          body: JSON.stringify(brForm),
        });
        setPwMsg(`Added branch "${res.branch.shortName}" with ${res.servicesAdded} ladies services!`);
      } else {
        await apiRequest(`/admin/branches/${branchModal.branch.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: `Glow & Go Studio – ${brForm.shortName}`,
            shortName: brForm.shortName,
            address: brForm.address,
            phone: brForm.phone,
            gstin: brForm.gstin,
            googleReviewUrl: brForm.googleReviewUrl,
          }),
        });
        setPwMsg(`Updated branch address/details for ${brForm.shortName}.`);
      }
      setBranchModal(null);
      await refreshSession();
      await loadAll();
      setTimeout(() => setPwMsg(''), 5000);
    } catch (err) {
      alert(err.message);
    } finally {
      setBrSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Financial Reports, Branches &amp; Admin
          </h1>
          <p className="text-xs text-ivory/65 flex flex-wrap items-center gap-2 mt-1">
            <span>Scope: <strong className="text-champagne-200">{branchLabel}</strong></span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                dbMode === 'mongodb'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                  : 'bg-amber-500/15 text-amber-200 border-amber-400/35'
              }`}
            >
              {dbMode === 'mongodb' ? 'Cloud Sync Active (MongoDB)' : 'Local JSON Store (Set MONGODB_URI for Multi-Device Sync)'}
            </span>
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

      {/* Tax Summary */}
      {analytics?.summary && (
        <div className="glass-panel rounded-2xl p-4 text-xs">
          <p className="text-ivory/60">GST Collected (Tax Liability)</p>
          <p className="font-display text-2xl font-bold text-blush-200 mt-1">
            {formatINR(analytics.summary.taxCollected)}
          </p>
        </div>
      )}

      {pwMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {pwMsg}
        </div>
      )}

      {/* Super Admin Branch Management */}
      {user?.role === 'superadmin' && (
        <div className="glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-ivory flex items-center gap-2">
                <Building2 className="w-5 h-5 text-champagne-400" /> Branch Management
              </h2>
              <p className="text-xs text-ivory/60">
                Add new branches (auto-copies full ladies services &amp; photos) or update branch receipt addresses.
              </p>
            </div>
            <button
              onClick={openAddBranch}
              className="gold-btn px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add New Branch
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {branches.map((br) => {
              const isOpen = br.isActive !== false;
              return (
                <div key={br.id} className="p-4 rounded-2xl bg-[#14141a] border border-champagne-500/20 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-champagne-200">{br.shortName}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                          isOpen
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                        }`}
                      >
                        {isOpen ? 'OPEN' : 'SHUTDOWN'}
                      </span>
                    </div>
                    <p className="text-[11px] text-ivory/65 leading-snug">{br.address || 'No address set'}</p>
                    {br.phone && <p className="text-[11px] text-champagne-300/80">{br.phone}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => openEditBranch(br)}
                      className="py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-ivory font-semibold flex items-center justify-center gap-1 transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Address
                    </button>
                    <button
                      onClick={async () => {
                        await toggleBranchStatus(br.id, !isOpen);
                        await loadAll();
                      }}
                      className={`py-2 rounded-xl font-semibold flex items-center justify-center gap-1 border transition ${
                        isOpen
                          ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-400/35 text-rose-200'
                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/40 text-emerald-200'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" /> {isOpen ? 'Shutdown' : 'Open'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Super Admin Password Management */}
      {user?.role === 'superadmin' && portalUsers.length > 0 && (
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-ivory flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-champagne-400" /> Account &amp; Password Management
            </h2>
            <button
              onClick={async () => {
                const nextPw = window.prompt('Enter NEW password for ALL portal accounts (min 6 characters). Everyone will sign in with this new password:', '');
                if (!nextPw) return;
                try {
                  const res = await apiRequest('/admin/users-password-all', {
                    method: 'PATCH',
                    body: JSON.stringify({ newPassword: nextPw }),
                  });
                  setPwMsg(`Updated password for ALL ${res.updatedCount} portal accounts! Old sessions signed out.`);
                  setTimeout(() => setPwMsg(''), 5000);
                } catch (err) {
                  alert(err.message);
                }
              }}
              className="gold-btn px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" /> Change All Passwords
            </button>
          </div>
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
                        setPwMsg(`Password updated for ${u.email} across all portals.`);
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

      {/* Add / Edit Branch Modal */}
      {branchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <form onSubmit={handleSaveBranch} className="w-full max-w-lg glass-panel rounded-3xl p-5 space-y-3.5 text-xs max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-champagne-500/20">
              <h3 className="font-display text-2xl font-bold gold-gradient-text">
                {branchModal.mode === 'add' ? 'Add New Glow & Go Branch' : `Edit ${branchModal.branch.shortName} Branch`}
              </h3>
              <button type="button" onClick={() => setBranchModal(null)} className="p-1.5 rounded-lg bg-white/5">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-ivory/75 mb-1">Branch City / Name *</label>
                <input
                  required
                  value={brForm.shortName}
                  onChange={(e) => setBrForm({ ...brForm, shortName: e.target.value })}
                  placeholder="e.g. Rajahmundry"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">Invoice Code (e.g. RJY)</label>
                <input
                  value={brForm.code}
                  disabled={branchModal.mode === 'edit'}
                  onChange={(e) => setBrForm({ ...brForm, code: e.target.value.toUpperCase() })}
                  placeholder="RJY"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-ivory/75 mb-1">Full Receipt Address *</label>
              <textarea
                required
                rows="2"
                value={brForm.address}
                onChange={(e) => setBrForm({ ...brForm, address: e.target.value })}
                placeholder="Building, Floor, Landmark, City, PIN"
                className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-ivory/75 mb-1">Branch Phone</label>
                <input
                  value={brForm.phone}
                  onChange={(e) => setBrForm({ ...brForm, phone: e.target.value })}
                  placeholder="+91 98480 00000"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">GSTIN (optional)</label>
                <input
                  value={brForm.gstin}
                  onChange={(e) => setBrForm({ ...brForm, gstin: e.target.value })}
                  placeholder="37AABCG..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
            </div>

            <div>
              <label className="block text-ivory/75 mb-1">Google Maps Review Link (WhatsApp Share)</label>
              <input
                type="url"
                value={brForm.googleReviewUrl}
                onChange={(e) => setBrForm({ ...brForm, googleReviewUrl: e.target.value })}
                placeholder="https://g.page/r/.../review or Google Maps link"
                className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
              />
            </div>

            {branchModal.mode === 'add' && (
              <div className="pt-2 border-t border-champagne-500/20 space-y-2.5">
                <p className="text-[11px] font-semibold text-champagne-300">
                  Optional: Create Branch Admin Login Account
                </p>
                <input
                  value={brForm.adminName}
                  onChange={(e) => setBrForm({ ...brForm, adminName: e.target.value })}
                  placeholder="Admin Name (e.g. Priya Rao)"
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    value={brForm.adminEmail}
                    onChange={(e) => setBrForm({ ...brForm, adminEmail: e.target.value })}
                    placeholder="branch@glowandgo.studio"
                    className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                  <input
                    type="password"
                    minLength="6"
                    value={brForm.adminPassword}
                    onChange={(e) => setBrForm({ ...brForm, adminPassword: e.target.value })}
                    placeholder="Password (min 6 chars)"
                    className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button type="submit" disabled={brSaving} className="flex-1 gold-btn py-3 rounded-xl text-sm disabled:opacity-60">
                {brSaving ? 'Saving...' : branchModal.mode === 'add' ? 'Create Branch' : 'Save Branch Changes'}
              </button>
              <button type="button" onClick={() => setBranchModal(null)} className="px-4 py-3 rounded-xl bg-white/10 text-ivory">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
