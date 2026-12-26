import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Clock,
  CheckCircle,
  Wallet,
  CalendarOff,
  Award,
  Download,
  MessageCircle,
  Calendar,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, formatINR } from '../lib/api';
import { downloadPayslipPdf } from '../lib/pdfReceipt';
import { useAuth } from '../context/AuthContext';
import { Tilt3DCard } from '../components/3d/StudioScene3D';

const ROLE_PRESETS = [
  'Senior Bridal Makeup Artist',
  'Makeup Artist',
  'Lead Hair Stylist',
  'Hair & Keratin Expert',
  'Skin & Facial Specialist',
  'Nail & Hand Care Technician',
  'Beauty & Grooming Specialist',
  'Salon Manager / Receptionist',
];

export default function StaffPayrollPage() {
  const { activeBranchId, writableBranchId, branches, user } = useAuth();
  const [staff, setStaff] = useState([]);
  const [salaries, setSalaries] = useState([]);
  const [attendanceList, setAttendanceList] = useState([]);
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [workerModal, setWorkerModal] = useState(null); // null | { mode: 'add' | 'edit', id?: string }
  const [payModal, setPayModal] = useState(null);
  const [kioskOpen, setKioskOpen] = useState(false);
  const [kioskStaffId, setKioskStaffId] = useState('');
  const [kioskPin, setKioskPin] = useState('');
  const [kioskNewPin, setKioskNewPin] = useState('');
  const [kioskConfirmPin, setKioskConfirmPin] = useState('');
  const [kioskNote, setKioskNote] = useState('');
  const [kioskMsg, setKioskMsg] = useState('');
  const [countsModal, setCountsModal] = useState(null); // null | staff member
  const [countsForm, setCountsForm] = useState({
    month: new Date().toISOString().slice(0, 7),
    presentDays: '0',
    absentDays: '0',
    weekOffDays: '0',
    halfDays: '0',
    lateCount: '0',
    overtimeHours: '0',
  });
  const [toast, setToast] = useState('');

  const [form, setForm] = useState({
    employeeId: '',
    name: '',
    designation: 'Senior Bridal Makeup Artist',
    phone: '',
    monthlySalary: '18000',
    commissionPercent: '8',
    kioskPin: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    branchId: writableBranchId,
    isActive: true,
  });

  const [payForm, setPayForm] = useState({
    month: new Date().toISOString().slice(0, 7),
    workingDays: '26',
    presentDays: '26',
    leaveDays: '0',
    overtimeHours: '0',
    bonus: '0',
    deductions: '0',
    paymentMethod: 'UPI',
  });

  const loadData = useCallback(async () => {
    try {
      const [stf, sal, att] = await Promise.all([
        apiRequest(`/staff?branchId=${activeBranchId}`),
        apiRequest(`/staff/salaries?branchId=${activeBranchId}`),
        apiRequest(`/staff/attendance?branchId=${activeBranchId}`),
      ]);
      setStaff(stf);
      setSalaries(sal);
      setAttendanceList(att);
    } catch (err) {
      console.error(err);
    }
  }, [activeBranchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddWorker = () => {
    setForm({
      employeeId: '',
      name: '',
      designation: 'Senior Bridal Makeup Artist',
      phone: '',
      monthlySalary: '18000',
      commissionPercent: '8',
      joiningDate: new Date().toISOString().slice(0, 10),
      branchId: writableBranchId,
      isActive: true,
    });
    setWorkerModal({ mode: 'add' });
  };

  const openEditWorker = (member) => {
    setForm({
      employeeId: member.employeeId || '',
      name: member.name || '',
      designation: member.designation || 'Makeup Artist',
      phone: member.phone || '',
      monthlySalary: String(member.monthlySalary ?? 15000),
      commissionPercent: String(member.commissionPercent ?? 5),
      kioskPin: '',
      joiningDate: member.joiningDate || new Date().toISOString().slice(0, 10),
      branchId: member.branchId || writableBranchId,
      isActive: member.isActive !== false,
    });
    setWorkerModal({ mode: 'edit', id: member.id });
  };

  const handleSaveWorker = async (e) => {
    e.preventDefault();
    try {
      if (workerModal.mode === 'add') {
        await apiRequest('/staff', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setToast(`Added worker "${form.name}" (${form.designation}).`);
      } else {
        await apiRequest(`/staff/${workerModal.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        setToast(`Updated worker "${form.name}" (${form.designation}).`);
      }
      setWorkerModal(null);
      setTimeout(() => setToast(''), 4000);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteWorker = async (member) => {
    if (!window.confirm(`Remove worker "${member.name}" (${member.employeeId})?`)) return;
    try {
      await apiRequest(`/staff/${member.id}`, { method: 'DELETE' });
      setToast(`Removed "${member.name}" from active roster.`);
      setTimeout(() => setToast(''), 4000);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAttendance = async (member, status, extra = {}) => {
    try {
      await apiRequest('/staff/attendance', {
        method: 'POST',
        body: JSON.stringify({
          staffId: member.id,
          date: attDate,
          status,
          ...extra,
        }),
      });
      setToast(`Marked ${member.name} as ${status} for ${attDate}${extra.notes ? ` (${extra.notes})` : ''}.`);
      setTimeout(() => setToast(''), 3500);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  // Compute live summary for the selected date (attDate)
  const dayRecords = attendanceList.filter((a) => a.date === attDate);
  const presentMembers = staff.filter((m) => dayRecords.find((r) => r.staffId === m.id)?.status === 'Present');
  const leaveMembers = staff.filter((m) => {
    const st = dayRecords.find((r) => r.staffId === m.id)?.status;
    return st === 'Leave' || st === 'Absent';
  });
  const halfDayMembers = staff.filter((m) => dayRecords.find((r) => r.staffId === m.id)?.status === 'Half-Day');
  const weekOffMembers = staff.filter((m) => dayRecords.find((r) => r.staffId === m.id)?.status === 'Week-Off');
  const lateMembers = staff.filter((m) => dayRecords.find((r) => r.staffId === m.id)?.isLate);
  const notMarkedCount = Math.max(
    0,
    staff.length - presentMembers.length - leaveMembers.length - halfDayMembers.length - weekOffMembers.length
  );

  const openCountsModal = (member) => {
    const ma = member.manualAttendance || {};
    const recs = attendanceList.filter((a) => a.staffId === member.id);
    setCountsForm({
      month: ma.month || new Date().toISOString().slice(0, 7),
      presentDays: String(ma.presentDays ?? recs.filter((r) => r.status === 'Present').length),
      absentDays: String(ma.absentDays ?? recs.filter((r) => r.status === 'Leave' || r.status === 'Absent').length),
      weekOffDays: String(ma.weekOffDays ?? recs.filter((r) => r.status === 'Week-Off').length),
      halfDays: String(ma.halfDays ?? recs.filter((r) => r.status === 'Half-Day').length),
      lateCount: String(ma.lateCount ?? recs.filter((r) => r.isLate).length),
      overtimeHours: String(ma.overtimeHours ?? recs.reduce((sum, r) => sum + Number(r.overtimeHours || 0), 0)),
    });
    setCountsModal(member);
  };

  const handlePaySalary = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/staff/salaries/pay', {
        method: 'POST',
        body: JSON.stringify({
          staffId: payModal.id,
          ...payForm,
        }),
      });
      setPayModal(null);
      setToast(`Paid ${formatINR(res.netSalary)} to ${res.staffName} and auto-logged to Branch Expenses!`);
      setTimeout(() => setToast(''), 5000);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Workers, Roles, Attendance &amp; Payroll
          </h1>
          <p className="text-xs text-ivory/65">
            Add or edit workers, roles, salary, commissions &amp; attendance. Paid salaries automatically sync into Branch Expenses!
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => {
              setKioskStaffId(staff[0]?.id || '');
              setKioskPin('');
              setKioskNewPin('');
              setKioskConfirmPin('');
              setKioskNote('');
              setKioskMsg('');
              setKioskOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#16161d] hover:bg-[#20202b] border border-champagne-400/45 text-champagne-200 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Clock className="w-4 h-4 text-champagne-400" /> Staff PIN Kiosk
          </button>
          <button
            onClick={openAddWorker}
            className="gold-btn px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Worker / Artist
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" /> {toast}
        </div>
      )}

      {/* LIVE ATTENDANCE SUMMARY BAR */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-champagne-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-champagne-200">
              Live Staff Attendance Summary
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ivory/60">Date:</span>
            <input
              type="date"
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#14141a] border border-champagne-500/30 text-champagne-100 text-xs font-semibold"
            />
            <button
              onClick={async () => {
                if (!window.confirm('Delete ALL attendance records for the current branch scope?')) return;
                try {
                  const res = await apiRequest(`/staff/attendance/clear?branchId=${activeBranchId}`, { method: 'DELETE' });
                  setToast(`Cleared ${res.cleared} attendance record(s).`);
                  setTimeout(() => setToast(''), 4000);
                  loadData();
                } catch (err) {
                  alert(err.message);
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 font-semibold flex items-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear All Attendance
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
            <p className="text-emerald-200/80 uppercase text-[10px]">Present</p>
            <p className="font-display text-2xl font-bold text-emerald-300 mt-0.5">{presentMembers.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35">
            <p className="text-rose-200/80 uppercase text-[10px]">On Leave / Absent</p>
            <p className="font-display text-2xl font-bold text-rose-300 mt-0.5">{leaveMembers.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-sky-500/15 border border-sky-400/35">
            <p className="text-sky-200/80 uppercase text-[10px]">Week-Off</p>
            <p className="font-display text-2xl font-bold text-sky-300 mt-0.5">{weekOffMembers.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30">
            <p className="text-amber-200/80 uppercase text-[10px]">Late / Half-Day</p>
            <p className="font-display text-2xl font-bold text-amber-300 mt-0.5">{lateMembers.length + halfDayMembers.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <p className="text-ivory/60 uppercase text-[10px]">Not Marked</p>
            <p className="font-display text-2xl font-bold text-ivory/80 mt-0.5">{notMarkedCount}</p>
          </div>
        </div>

        {leaveMembers.length > 0 && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex flex-wrap items-center gap-2">
            <CalendarOff className="w-4 h-4 shrink-0 text-rose-300" />
            <span className="font-bold">On Leave ({attDate}):</span>
            {leaveMembers.map((lm) => {
              const rec = dayRecords.find((r) => r.staffId === lm.id);
              return (
                <span key={lm.id} className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 font-semibold">
                  {lm.name}{rec?.notes ? ` (${rec.notes})` : ''}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Workers 3D Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {staff.map((m) => {
          const att = dayRecords.find((a) => a.staffId === m.id) || null;
          const inactive = m.isActive === false;
          const isOnLeave = att?.status === 'Leave' || att?.status === 'Absent';
          const isPresent = att?.status === 'Present';
          const isHalf = att?.status === 'Half-Day';
          const isWeekOff = att?.status === 'Week-Off';
          return (
            <Tilt3DCard
              key={m.id}
              className={`p-5 flex flex-col justify-between space-y-4 ${inactive ? 'opacity-65' : ''} ${
                isOnLeave ? 'border-rose-400/60' : isWeekOff ? 'border-sky-400/50' : isPresent ? 'border-emerald-400/40' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-champagne-500/15 text-champagne-200 border border-champagne-500/30">
                        {m.employeeId} · {m.branchId}
                      </span>
                      <span
                        className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                          m.pinSet
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                            : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                        }`}
                      >
                        {m.pinSet ? 'PIN Ready' : 'No PIN Yet'}
                      </span>
                      {inactive && (
                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                          Inactive
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-xl font-bold text-ivory mt-2 truncate">{m.name}</h3>
                    <p className="text-xs text-champagne-200/85">{m.designation}</p>
                    {m.phone && <p className="text-[11px] text-ivory/50 mt-0.5">{m.phone}</p>}
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditWorker(m)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-champagne-500/25 text-champagne-200 border border-champagne-400/30 transition"
                        title="Edit Worker Name, Role & Salary"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteWorker(m)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/25 text-rose-300 border border-rose-400/30 transition"
                        title="Remove Worker"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-ivory/55 uppercase">Monthly Salary</p>
                      <p className="font-bold text-sm text-champagne-300">{formatINR(m.monthlySalary)}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="text-ivory/55 flex items-center gap-1">
                      <Award className="w-3 h-3 text-champagne-400" /> Bills
                    </span>
                    <p className="font-bold text-ivory mt-0.5">{m.billsHandled || 0}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="text-ivory/55">Sales</span>
                    <p className="font-bold text-emerald-300 mt-0.5">{formatINR(m.revenueGenerated)}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-champagne-500/10 border border-champagne-400/25">
                    <span className="text-champagne-200/80">Comm ({m.commissionPercent || 5}%)</span>
                    <p className="font-bold text-champagne-300 mt-0.5">{formatINR(m.commissionEarned)}</p>
                  </div>
                </div>
              </div>

              {/* Selected Date Attendance Actions */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ivory/65 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-champagne-400" /> {attDate}:
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      isPresent
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : isOnLeave
                        ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                        : isHalf
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                        : 'bg-white/10 text-ivory/55'
                    }`}
                  >
                    {att
                      ? `${att.status}${att.checkIn ? ` (${att.checkIn}${att.checkOut ? ` - ${att.checkOut}` : ''})` : ''}${att.isLate ? ' · Late' : ''}`
                      : 'Not Marked'}
                  </span>
                </div>

                {att?.notes && (
                  <p className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                    isOnLeave
                      ? 'bg-rose-500/10 border-rose-400/30 text-rose-200'
                      : 'bg-white/5 border-white/10 text-ivory/70'
                  }`}>
                    Note: {att.notes}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px]">
                  <button
                    onClick={() => handleAttendance(m, 'Present', { checkIn: new Date().toTimeString().slice(0, 5), isLate: false })}
                    className={`py-1.5 rounded-lg font-semibold transition border ${
                      isPresent && !att?.isLate
                        ? 'bg-emerald-500 text-obsidian border-emerald-400'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/25'
                    }`}
                  >
                    Present
                  </button>
                  <button
                    onClick={() =>
                      handleAttendance(m, 'Present', {
                        checkIn: att?.checkIn || '09:30',
                        checkOut: new Date().toTimeString().slice(0, 5),
                        isLate: Boolean(att?.isLate),
                        notes: att?.notes || '',
                      })
                    }
                    className="py-1.5 rounded-lg bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/25 text-champagne-200 font-semibold"
                  >
                    Out
                  </button>
                  <button
                    onClick={() =>
                      handleAttendance(m, 'Half-Day', {
                        checkIn: att?.checkIn || '09:30',
                        notes: 'Half-Day shift',
                      })
                    }
                    className={`py-1.5 rounded-lg font-semibold transition border ${
                      isHalf
                        ? 'bg-amber-400 text-obsidian border-amber-300'
                        : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-400/25'
                    }`}
                  >
                    Half
                  </button>
                  <button
                    onClick={() =>
                      handleAttendance(m, 'Week-Off', {
                        checkIn: '',
                        checkOut: '',
                        isLate: false,
                        notes: 'Weekly Off',
                      })
                    }
                    className={`py-1.5 rounded-lg font-semibold transition border ${
                      isWeekOff
                        ? 'bg-sky-500 text-obsidian border-sky-400'
                        : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border-sky-400/30'
                    }`}
                  >
                    Week-Off
                  </button>
                  <button
                    onClick={() => {
                      const reason = window.prompt(`Leave reason for ${m.name} on ${attDate} (optional):`, 'Personal Leave');
                      if (reason === null) return;
                      handleAttendance(m, 'Leave', { checkIn: '', checkOut: '', isLate: false, notes: reason.trim() });
                    }}
                    className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-0.5 transition border ${
                      isOnLeave
                        ? 'bg-rose-500 text-white border-rose-400 shadow-lg'
                        : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border-rose-400/35'
                    }`}
                  >
                    <CalendarOff className="w-3 h-3" /> Leave
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => openCountsModal(m)}
                    className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-champagne-500/25 text-champagne-200 text-[11px] font-semibold transition"
                  >
                    Edit Counts (P/A/WO/OT)
                  </button>
                  <button
                    onClick={() => {
                      const ma = m.manualAttendance || {};
                      const recs = attendanceList.filter((a) => a.staffId === m.id);
                      setPayForm((prev) => ({
                        ...prev,
                        month: ma.month || prev.month,
                        presentDays: String(ma.presentDays || recs.filter((r) => r.status === 'Present').length || 26),
                        leaveDays: String(ma.absentDays || recs.filter((r) => r.status === 'Leave' || r.status === 'Absent').length || 0),
                        overtimeHours: String(ma.overtimeHours || recs.reduce((s, r) => s + Number(r.overtimeHours || 0), 0) || 0),
                        bonus: String(m.commissionEarned || 0),
                      }));
                      setPayModal(m);
                    }}
                    className="py-2 rounded-xl bg-gradient-to-r from-champagne-500/25 to-champagne-400/15 hover:from-champagne-500/35 border border-champagne-400/40 text-champagne-100 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                  >
                    <Wallet className="w-3.5 h-3.5" /> Pay Salary
                  </button>
                </div>
              </div>
            </Tilt3DCard>
          );
        })}
      </div>

      {/* Monthly Attendance Overview */}
      <div className="glass-panel rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-champagne-400" />
          <h2 className="font-display text-xl font-bold text-ivory">Monthly Attendance Register</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {staff.map((m) => {
            const recs = attendanceList.filter((a) => a.staffId === m.id);
            const ma = m.manualAttendance || {};
            const hasManual = Boolean(ma.month);
            const present = hasManual ? ma.presentDays : recs.filter((r) => r.status === 'Present').length;
            const leaves = hasManual ? ma.absentDays : recs.filter((r) => r.status === 'Leave' || r.status === 'Absent').length;
            const weekOff = hasManual ? ma.weekOffDays : recs.filter((r) => r.status === 'Week-Off').length;
            const lates = hasManual ? ma.lateCount : recs.filter((r) => r.isLate).length;
            const ot = hasManual ? ma.overtimeHours : recs.reduce((sum, r) => sum + Number(r.overtimeHours || 0), 0);
            return (
              <div key={m.id} className="p-3.5 rounded-2xl bg-[#14141a] border border-white/10 space-y-2">
                <div className="flex items-center justify-between font-bold text-champagne-200">
                  <span>{m.name}</span>
                  <button
                    onClick={() => openCountsModal(m)}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-champagne-500/15 border border-champagne-400/30 text-champagne-200 hover:bg-champagne-500/25"
                  >
                    Edit Counts
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300">Present: {present}d</span>
                  <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-200">Absent/Leave: {leaves}d</span>
                  <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-200">Week-Off: {weekOff}d</span>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-200">Late: {lates}</span>
                  <span className="px-2 py-0.5 rounded-lg bg-champagne-500/15 text-champagne-200">OT: {ot}h</span>
                </div>
                {hasManual && (
                  <p className="text-[10px] text-champagne-300/70">Admin Override ({ma.month})</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Salary Payment History */}
      <div className="glass-panel rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-champagne-400" />
          <h2 className="font-display text-xl font-bold text-ivory">Salary Payment History &amp; Payslips</h2>
        </div>
        {salaries.length === 0 ? (
          <p className="text-xs text-ivory/55 py-4">
            No salary payouts recorded yet. Paying a salary automatically records it in Branch Expenses.
          </p>
        ) : (
          <div className="space-y-2">
            {salaries.map((sal) => {
              const member = staff.find((st) => st.id === sal.staffId);
              return (
                <div
                  key={sal.id}
                  className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-champagne-200">
                      {sal.staffName} · {sal.month} ({sal.branchId})
                    </p>
                    <p className="text-ivory/60">
                      Base {formatINR(sal.baseSalary)} · Present {sal.presentDays}/{sal.workingDays}d · OT {sal.overtimeHours}h · Deductions {formatINR(sal.deductions)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-right mr-2">
                      <p className="font-bold text-sm text-emerald-300">{formatINR(sal.netSalary)} Paid</p>
                      <p className="text-[10px] text-ivory/55">{sal.paymentMethod} · Synced to Expenses</p>
                    </div>
                    <button
                      onClick={() => downloadPayslipPdf(sal, member, sal.branchId)}
                      className="px-3 py-2 rounded-xl bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/35 text-champagne-100 font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> Payslip PDF
                    </button>
                    <button
                      onClick={() => {
                        const raw = (member?.phone || '').replace(/\D/g, '');
                        const phone = raw || window.prompt(`Enter ${sal.staffName}'s WhatsApp mobile:`, '');
                        if (!phone) return;
                        const d = phone.replace(/\D/g, '');
                        const intl = d.length === 10 ? `91${d}` : d;
                        const msg = `✨ *GLOW & GO STUDIO — SALARY PAYSLIP*\n👩🏻‍🎨 Artist: ${sal.staffName}\n📅 Month: ${sal.month}\n💰 Net Paid: ₹${sal.netSalary}\n✅ Mode: ${sal.paymentMethod}\nThank you for your wonderful work! 💖`;
                        window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                      }}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 font-semibold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Worker Modal */}
      {workerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <form onSubmit={handleSaveWorker} className="w-full max-w-lg glass-panel rounded-3xl p-5 space-y-3.5 text-xs max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-champagne-500/20">
              <h3 className="font-display text-2xl font-bold gold-gradient-text">
                {workerModal.mode === 'add' ? 'Add Worker / Beauty Artist' : 'Edit Worker Details'}
              </h3>
              <button type="button" onClick={() => setWorkerModal(null)} className="p-1.5 rounded-lg bg-white/5">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-ivory/75 mb-1">Worker Full Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Kavya Sri"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">Employee ID (auto if blank)</label>
                <input
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  placeholder="e.g. GGN-04"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
            </div>

            <div>
              <label className="block text-ivory/75 mb-1">Role / Designation *</label>
              <input
                required
                list="glow-role-presets"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Select or type role..."
                className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
              />
              <datalist id="glow-role-presets">
                {ROLE_PRESETS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {ROLE_PRESETS.slice(0, 5).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setForm({ ...form, designation: r })}
                    className={`px-2 py-0.5 rounded-lg border text-[10px] ${
                      form.designation === r
                        ? 'bg-champagne-500/25 border-champagne-400 text-champagne-100 font-bold'
                        : 'bg-[#14141a] border-white/10 text-ivory/65'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-ivory/75 mb-1">Mobile Number</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="98480..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">Monthly Salary (₹) *</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={form.monthlySalary}
                  onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">Commission (%)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={form.commissionPercent}
                  onChange={(e) => setForm({ ...form, commissionPercent: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">Reset / Set PIN (optional)</label>
                <input
                  type="text"
                  maxLength="6"
                  value={form.kioskPin}
                  onChange={(e) => setForm({ ...form, kioskPin: e.target.value })}
                  placeholder="Leave blank to keep / worker sets"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-ivory/75 mb-1">Joining Date</label>
                <input
                  type="date"
                  value={form.joiningDate}
                  onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                />
              </div>
              {user?.role === 'superadmin' && (
                <div>
                  <label className="block text-ivory/75 mb-1">Branch</label>
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-ivory/75 mb-1">Worker Status</label>
                <select
                  value={form.isActive ? 'active' : 'inactive'}
                  onChange={(e) => setForm({ ...form, isActive: e.target.value === 'active' })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive / On Hold</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="flex-1 gold-btn py-3 rounded-xl text-sm">
                {workerModal.mode === 'add' ? 'Save New Worker' : 'Update Worker Details'}
              </button>
              <button
                type="button"
                onClick={() => setWorkerModal(null)}
                className="px-4 py-3 rounded-xl bg-white/10 text-ivory"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Staff PIN Self Check-In / Check-Out / Leave Kiosk Modal */}
      {kioskOpen && (() => {
        const selectedMember = staff.find((st) => st.id === kioskStaffId) || staff[0];
        const hasPinReady = Boolean(selectedMember?.pinSet);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="w-full max-w-md glass-panel rounded-3xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-champagne-500/20">
                <div>
                  <h3 className="font-display text-2xl font-bold gold-gradient-text">
                    Staff Self Check-In Kiosk
                  </h3>
                  <p className="text-[11px] text-ivory/60">
                    {hasPinReady
                      ? 'PIN Ready · Enter your PIN to mark Present, Check Out, or Leave'
                      : 'First-Time Setup · Generate your personal 4-digit PIN first'}
                  </p>
                </div>
                <button onClick={() => setKioskOpen(false)} className="p-1.5 rounded-lg bg-white/5">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <select
                  value={kioskStaffId}
                  onChange={(e) => {
                    setKioskStaffId(e.target.value);
                    setKioskPin('');
                    setKioskNewPin('');
                    setKioskConfirmPin('');
                    setKioskMsg('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-champagne-500/30 text-ivory font-semibold"
                >
                  {staff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} — {st.pinSet ? '✓ PIN Ready' : 'Generate PIN First'}
                    </option>
                  ))}
                </select>

                {!hasPinReady ? (
                  <div className="space-y-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/30">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-200">Step 1: Generate Your PIN</span>
                      <button
                        type="button"
                        onClick={() => {
                          const rand = String(Math.floor(1000 + Math.random() * 9000));
                          setKioskNewPin(rand);
                          setKioskConfirmPin(rand);
                          setKioskMsg(`Generated PIN: ${rand} — remember it & click Activate PIN!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-champagne-500/20 border border-champagne-400/40 text-champagne-200 font-bold text-[10px]"
                      >
                        Auto-Generate 4-Digit PIN
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength="6"
                      value={kioskNewPin}
                      onChange={(e) => setKioskNewPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="Create 4-digit PIN"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#14141a] border border-champagne-400/40 text-center text-lg tracking-[0.4em] text-champagne-200 font-bold"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength="6"
                      value={kioskConfirmPin}
                      onChange={(e) => setKioskConfirmPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="Confirm PIN"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-center text-lg tracking-[0.4em] text-ivory font-bold"
                    />
                    {kioskMsg && (
                      <p className="p-2.5 rounded-xl bg-black/40 border border-champagne-400/30 text-champagne-100 text-center font-semibold">
                        {kioskMsg}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        if (kioskNewPin.length < 4) {
                          setKioskMsg('PIN must be at least 4 digits.');
                          return;
                        }
                        if (kioskNewPin !== kioskConfirmPin) {
                          setKioskMsg('PINs do not match.');
                          return;
                        }
                        try {
                          await apiRequest('/staff/kiosk/set-pin', {
                            method: 'POST',
                            body: JSON.stringify({ staffId: selectedMember.id, pin: kioskNewPin }),
                          });
                          setKioskMsg(`✓ PIN activated for ${selectedMember.name}! Enter your PIN now to mark Present or Check Out.`);
                          setKioskNewPin('');
                          setKioskConfirmPin('');
                          await loadData();
                        } catch (err) {
                          setKioskMsg(err.message);
                        }
                      }}
                      className="w-full gold-btn py-3 rounded-xl text-sm"
                    >
                      Confirm &amp; Activate My PIN
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold">
                      <span>✓ {selectedMember?.name}&apos;s PIN is Active &amp; Ready</span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Forgot PIN? Reset PIN for ${selectedMember.name} and generate a new one?`)) return;
                          try {
                            await apiRequest('/staff/kiosk/reset-pin', {
                              method: 'POST',
                              body: JSON.stringify({ staffId: selectedMember.id }),
                            });
                            setKioskPin('');
                            setKioskNewPin('');
                            setKioskConfirmPin('');
                            setKioskMsg('PIN reset! Generate your new 4-digit PIN below.');
                            await loadData();
                          } catch (err) {
                            setKioskMsg(err.message);
                          }
                        }}
                        className="text-[10px] underline text-amber-200 hover:text-amber-100 font-bold"
                      >
                        Forgot PIN?
                      </button>
                    </div>

                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength="6"
                      value={kioskPin}
                      onChange={(e) => setKioskPin(e.target.value)}
                      placeholder="Enter your PIN"
                      className="w-full px-4 py-3 rounded-xl bg-[#14141a] border border-champagne-400/40 text-center text-lg tracking-[0.5em] text-champagne-200 font-bold"
                    />

                    <input
                      value={kioskNote}
                      onChange={(e) => setKioskNote(e.target.value)}
                      placeholder="Optional note / leave reason"
                      className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    />

                    {kioskMsg && (
                      <p className="p-2.5 rounded-xl bg-champagne-500/15 border border-champagne-400/35 text-champagne-100 text-center font-semibold">
                        {kioskMsg}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {['checkin', 'checkout', 'leave'].map((act) => (
                        <button
                          key={act}
                          type="button"
                          onClick={async () => {
                            setKioskMsg('');
                            try {
                              const res = await apiRequest('/staff/kiosk/punch', {
                                method: 'POST',
                                body: JSON.stringify({
                                  staffId: selectedMember.id,
                                  pin: kioskPin,
                                  action: act,
                                  notes: kioskNote,
                                }),
                              });
                              setKioskMsg(
                                act === 'checkin'
                                  ? `✓ ${res.staff} marked PRESENT (${res.record.checkIn})`
                                  : act === 'checkout'
                                  ? `✓ ${res.staff} CHECKED OUT (${res.record.checkOut})`
                                  : `✓ ${res.staff} marked ON LEAVE`
                              );
                              setKioskPin('');
                              setKioskNote('');
                              loadData();
                            } catch (err) {
                              setKioskMsg(err.message);
                            }
                          }}
                          className={`py-3 rounded-xl font-bold uppercase text-[11px] transition ${
                            act === 'checkin'
                              ? 'bg-emerald-500 text-obsidian hover:brightness-110'
                              : act === 'checkout'
                              ? 'gold-btn'
                              : 'bg-rose-500/25 border border-rose-400/40 text-rose-200 hover:bg-rose-500/35'
                          }`}
                        >
                          {act === 'checkin' ? 'Present' : act === 'checkout' ? 'Check Out' : 'Leave'}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Admin Manual Attendance Counts Modal */}
      {countsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest(`/staff/${countsModal.id}/attendance-summary`, {
                  method: 'PUT',
                  body: JSON.stringify(countsForm),
                });
                setToast(`Saved typed attendance counts for ${countsModal.name} (${countsForm.month}).`);
                setCountsModal(null);
                setTimeout(() => setToast(''), 4000);
                loadData();
              } catch (err) {
                alert(err.message);
              }
            }}
            className="w-full max-w-md glass-panel rounded-3xl p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-champagne-500/20">
              <div>
                <h3 className="font-display text-2xl font-bold gold-gradient-text">
                  Edit Monthly Attendance
                </h3>
                <p className="text-[11px] text-ivory/60">{countsModal.name} · Type exact days &amp; OT hours</p>
              </div>
              <button type="button" onClick={() => setCountsModal(null)} className="p-1.5 rounded-lg bg-white/5">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-ivory/75 mb-1">Month</label>
              <input
                type="month"
                value={countsForm.month}
                onChange={(e) => setCountsForm({ ...countsForm, month: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-emerald-300 mb-1">Present Days</label>
                <input
                  type="number"
                  min="0"
                  max="31"
                  value={countsForm.presentDays}
                  onChange={(e) => setCountsForm({ ...countsForm, presentDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-emerald-400/35 text-ivory font-bold"
                />
              </div>
              <div>
                <label className="block text-rose-300 mb-1">Absent / Leave Days</label>
                <input
                  type="number"
                  min="0"
                  max="31"
                  value={countsForm.absentDays}
                  onChange={(e) => setCountsForm({ ...countsForm, absentDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-rose-400/35 text-ivory font-bold"
                />
              </div>
              <div>
                <label className="block text-sky-300 mb-1">Week-Off Days</label>
                <input
                  type="number"
                  min="0"
                  max="15"
                  value={countsForm.weekOffDays}
                  onChange={(e) => setCountsForm({ ...countsForm, weekOffDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-sky-400/35 text-ivory font-bold"
                />
              </div>
              <div>
                <label className="block text-amber-300 mb-1">Half-Days</label>
                <input
                  type="number"
                  min="0"
                  max="31"
                  value={countsForm.halfDays}
                  onChange={(e) => setCountsForm({ ...countsForm, halfDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-amber-400/35 text-ivory font-bold"
                />
              </div>
              <div>
                <label className="block text-ivory/75 mb-1">Late Count</label>
                <input
                  type="number"
                  min="0"
                  max="31"
                  value={countsForm.lateCount}
                  onChange={(e) => setCountsForm({ ...countsForm, lateCount: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory font-bold"
                />
              </div>
              <div>
                <label className="block text-champagne-300 mb-1">Overtime Hours (OT)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={countsForm.overtimeHours}
                  onChange={(e) => setCountsForm({ ...countsForm, overtimeHours: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-champagne-400/35 text-ivory font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="flex-1 gold-btn py-3 rounded-xl text-sm">
                Save Attendance Counts
              </button>
              <button type="button" onClick={() => setCountsModal(null)} className="px-4 py-3 rounded-xl bg-white/10 text-ivory">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pay Salary Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form onSubmit={handlePaySalary} className="w-full max-w-md glass-panel rounded-3xl p-5 space-y-3 text-xs">
            <h3 className="font-display text-xl font-bold gold-gradient-text">
              Pay Salary · {payModal.name}
            </h3>
            <p className="text-ivory/65">
              Base Monthly Salary: <strong className="text-champagne-200">{formatINR(payModal.monthlySalary)}</strong>
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-ivory/70 mb-1">Salary Month</label>
                <input
                  type="month"
                  value={payForm.month}
                  onChange={(e) => setPayForm({ ...payForm, month: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Payment Method</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Present Days (of 26)</label>
                <input
                  type="number"
                  value={payForm.presentDays}
                  onChange={(e) => setPayForm({ ...payForm, presentDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Unpaid Leave Days</label>
                <input
                  type="number"
                  value={payForm.leaveDays}
                  onChange={(e) => setPayForm({ ...payForm, leaveDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Overtime Hours</label>
                <input
                  type="number"
                  value={payForm.overtimeHours}
                  onChange={(e) => setPayForm({ ...payForm, overtimeHours: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-ivory/70 mb-1">Commission / Bonus (₹)</label>
                <input
                  type="number"
                  value={payForm.bonus}
                  onChange={(e) => setPayForm({ ...payForm, bonus: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="submit" className="flex-1 gold-btn py-3 rounded-xl text-sm">
                Confirm Pay &amp; Sync Expense
              </button>
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="px-4 py-3 rounded-xl bg-white/10 text-ivory"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
