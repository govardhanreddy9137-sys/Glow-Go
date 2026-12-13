import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  Clock,
  Plus,
  Sparkles,
  MessageCircle,
  ArrowRight,
  CheckCircle2,
  Armchair,
  X,
  Trash2,
} from 'lucide-react';
import { apiRequest, formatINR } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Tilt3DCard } from '../components/3d/StudioScene3D';

const STATIONS = [
  'Bridal Suite',
  'Hair Spa Chair 1',
  'Hair Spa Chair 2',
  'Facial Sanctuary',
  'Nail Bar',
];

export default function AppointmentsPage() {
  const { activeBranchId, writableBranchId, activeBranchObj } = useAuth();
  const { loadFromBooking } = useCart();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    date: new Date().toISOString().slice(0, 10),
    timeSlot: '11:30',
    station: 'Bridal Suite',
    staffName: '',
    selectedServiceIds: [],
    advancePaid: '',
    status: 'Scheduled',
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [appts, svcs, stf] = await Promise.all([
        apiRequest(`/appointments?branchId=${activeBranchId}&status=${statusFilter}`),
        apiRequest(`/services?branchId=${writableBranchId}&activeOnly=true`),
        apiRequest(`/staff?branchId=${writableBranchId}`),
      ]);
      setAppointments(appts);
      setServices(svcs);
      setStaff(stf);
    } catch (err) {
      console.error(err);
    }
  }, [activeBranchId, writableBranchId, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const socket = getSocket();
    const handler = () => loadData();
    socket.on('studio:update', handler);
    return () => socket.off('studio:update', handler);
  }, [loadData]);

  const toggleService = (id) => {
    setForm((prev) => ({
      ...prev,
      selectedServiceIds: prev.selectedServiceIds.includes(id)
        ? prev.selectedServiceIds.filter((x) => x !== id)
        : [...prev.selectedServiceIds, id],
    }));
  };

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    const chosen = services.filter((s) => form.selectedServiceIds.includes(s.id));
    if (chosen.length === 0) {
      alert('Please select at least one beauty service.');
      return;
    }
    try {
      await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          branchId: writableBranchId,
          customerName: form.customerName.trim() || 'Walk-in Guest',
          customerPhone: form.customerPhone.trim(),
          date: form.date,
          timeSlot: form.timeSlot,
          station: form.station,
          staffName: form.staffName,
          services: chosen.map((c) => ({
            serviceId: c.id,
            name: c.name,
            category: c.category,
            itemType: c.itemType,
            price: c.price,
            quantity: 1,
          })),
          advancePaid: Number(form.advancePaid || 0),
          status: form.status,
          notes: form.notes,
        }),
      });
      setModalOpen(false);
      setForm({
        customerName: '',
        customerPhone: '',
        date: new Date().toISOString().slice(0, 10),
        timeSlot: '11:30',
        station: 'Bridal Suite',
        staffName: '',
        selectedServiceIds: [],
        advancePaid: '',
        status: 'Scheduled',
        notes: '',
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await apiRequest(`/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this booking?')) return;
    try {
      await apiRequest(`/appointments/${id}`, { method: 'DELETE' });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSendToBilling = (appt) => {
    loadFromBooking({
      bookingItems: appt.services || [],
      meta: {
        appointmentId: appt.id,
        bookingCode: appt.bookingCode,
        customerName: appt.customerName === 'Walk-in Guest' ? '' : appt.customerName,
        customerPhone: appt.customerPhone || '',
        staffName: appt.staffName || '',
        advancePaid: Number(appt.advancePaid || 0),
      },
    });
    navigate('/billing');
  };

  const handleWhatsAppConfirm = (appt) => {
    const raw = (appt.customerPhone || '').replace(/\D/g, '');
    const phone = raw || window.prompt('Enter guest mobile number for WhatsApp booking confirmation:', '');
    if (!phone) return;
    const digits = phone.replace(/\D/g, '');
    const intl = digits.length === 10 ? `91${digits}` : digits;
    const svcText = (appt.services || []).map((s) => s.name).join(', ');
    const msg = [
      '✨ *GLOW & GO BEAUTY STUDIO*',
      'Your appointment is confirmed! 💖',
      '',
      `📌 *Booking:* ${appt.bookingCode}`,
      `🏢 *Branch:* ${appt.branchId}`,
      `📅 *Date & Time:* ${appt.date} at ${appt.timeSlot}`,
      `💺 *Studio Suite:* ${appt.station}`,
      `💄 *Services:* ${svcText}`,
      appt.staffName ? `👩🏻‍🎨 *Artist:* ${appt.staffName}` : '',
      Number(appt.advancePaid) > 0 ? `💰 *Advance Paid:* ₹${appt.advancePaid}` : '',
      '',
      'We look forward to pampering you! ✨',
    ]
      .filter(Boolean)
      .join('\n');
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const inChairList = appointments.filter((a) => a.status === 'In Chair');

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Bridal Bookings &amp; Live Studio Chairs
          </h1>
          <p className="text-xs text-ivory/65">
            Schedule bridal &amp; beauty appointments, track live chairs, send WhatsApp confirmations &amp; move straight to billing.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="gold-btn px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> New Bridal / Salon Booking
        </button>
      </div>

      {/* LIVE STUDIO FLOOR STATIONS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-champagne-200 flex items-center gap-2">
            <Armchair className="w-4 h-4 text-champagne-400" /> Live Studio Floor Stations ({inChairList.length} Active)
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {STATIONS.map((station) => {
            const active = inChairList.find((a) => a.station === station);
            return (
              <Tilt3DCard
                key={station}
                className={`p-4 flex flex-col justify-between ${
                  active ? 'border-champagne-400/70' : 'opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-champagne-200">{station}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                        active
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                          : 'bg-white/10 text-ivory/50'
                      }`}
                    >
                      {active ? 'In Chair' : 'Available'}
                    </span>
                  </div>
                  {active ? (
                    <div className="mt-2.5 space-y-1 text-xs">
                      <p className="font-semibold text-ivory truncate">{active.customerName}</p>
                      <p className="text-[11px] text-champagne-300 truncate">
                        {(active.services || []).map((s) => s.name).join(', ')}
                      </p>
                      {active.staffName && (
                        <p className="text-[10px] text-ivory/55">Artist: {active.staffName}</p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 text-[11px] text-ivory/45">Ready for next guest</p>
                  )}
                </div>

                {active && (
                  <button
                    onClick={() => handleSendToBilling(active)}
                    className="mt-3 w-full gold-btn py-2 rounded-xl text-[11px] flex items-center justify-center gap-1"
                  >
                    Send to Billing <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </Tilt3DCard>
            );
          })}
        </div>
      </div>

      {/* APPOINTMENTS SCHEDULE */}
      <div className="glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-ivory flex items-center gap-2">
            <Calendar className="w-5 h-5 text-champagne-400" /> Appointments &amp; Bridal Calendar
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Scheduled', 'In Chair', 'Completed'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  statusFilter === st
                    ? 'gold-btn'
                    : 'bg-[#14141a] text-ivory/70 border border-white/10'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {appointments.length === 0 ? (
          <p className="text-xs text-ivory/55 py-8 text-center">No bookings in this view yet.</p>
        ) : (
          <div className="space-y-3">
            {appointments.map((appt) => (
              <div
                key={appt.id}
                className="p-4 rounded-2xl bg-[#14141a] border border-champagne-500/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-champagne-200">{appt.bookingCode}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-ivory/75 text-[10px] uppercase">
                      {appt.branchId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-champagne-500/15 text-champagne-200 text-[10px]">
                      {appt.station}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        appt.status === 'In Chair'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : appt.status === 'Completed'
                          ? 'bg-champagne-500/25 text-champagne-200'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-ivory">
                    {appt.customerName}
                    {appt.customerPhone ? ` · ${appt.customerPhone}` : ''}
                  </p>
                  <p className="text-ivory/65 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-champagne-400" /> {appt.date} at {appt.timeSlot}
                    </span>
                    {appt.staffName && <span>· Artist: {appt.staffName}</span>}
                    <span>· {(appt.services || []).map((s) => s.name).join(', ')}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="text-right mr-2">
                    <p className="font-display text-lg font-bold text-champagne-300">
                      {formatINR(appt.estimatedTotal)}
                    </p>
                    {Number(appt.advancePaid) > 0 && (
                      <p className="text-[10px] text-emerald-300">Advance: {formatINR(appt.advancePaid)}</p>
                    )}
                  </div>

                  <button
                    onClick={() => handleWhatsAppConfirm(appt)}
                    className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 font-semibold flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </button>

                  {appt.status === 'Scheduled' && (
                    <button
                      onClick={() => handleStatusChange(appt.id, 'In Chair')}
                      className="px-3 py-2 rounded-xl bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/40 text-champagne-100 font-semibold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Check-in Chair
                    </button>
                  )}

                  {appt.status !== 'Completed' && (
                    <button
                      onClick={() => handleSendToBilling(appt)}
                      className="gold-btn px-3.5 py-2 rounded-xl flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Bill Now
                    </button>
                  )}

                  <button
                    onClick={() => handleDelete(appt.id)}
                    className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-ivory/60 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* NEW BOOKING MODAL */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="w-full max-w-lg glass-panel rounded-3xl p-5 space-y-4 max-h-[92dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-2 border-b border-champagne-500/20">
                <h3 className="font-display text-2xl font-bold gold-gradient-text">
                  Book Bridal / Salon Slot ({activeBranchObj?.shortName || writableBranchId})
                </h3>
                <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg bg-white/5">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateBooking} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    placeholder="Guest Name (optional)"
                    className="px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                  <input
                    value={form.customerPhone}
                    onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                    placeholder="Mobile (optional)"
                    className="px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-ivory/70 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    />
                  </div>
                  <div>
                    <label className="block text-ivory/70 mb-1">Time Slot</label>
                    <input
                      type="time"
                      required
                      value={form.timeSlot}
                      onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-ivory/70 mb-1">Suite / Chair</label>
                    <select
                      value={form.station}
                      onChange={(e) => setForm({ ...form, station: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    >
                      {STATIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-ivory/70 mb-1">Assign Artist</label>
                    <select
                      value={form.staffName}
                      onChange={(e) => setForm({ ...form, staffName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    >
                      <option value="">Any Available Artist</option>
                      {staff.map((st) => (
                        <option key={st.id} value={st.name}>{st.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-ivory/70 mb-1">Select Services ({form.selectedServiceIds.length} chosen)</label>
                  <div className="max-h-36 overflow-y-auto space-y-1 p-2 rounded-xl bg-[#14141a] border border-white/10">
                    {services.map((s) => {
                      const checked = form.selectedServiceIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center justify-between p-1.5 rounded-lg cursor-pointer ${
                            checked ? 'bg-champagne-500/20 text-champagne-100' : 'hover:bg-white/5'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate pr-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleService(s.id)}
                              className="accent-champagne-400"
                            />
                            <span className="truncate">{s.name}</span>
                          </span>
                          <span className="font-bold text-champagne-300 shrink-0">{formatINR(s.price)}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min="0"
                    value={form.advancePaid}
                    onChange={(e) => setForm({ ...form, advancePaid: e.target.value })}
                    placeholder="Advance Token (₹ optional)"
                    className="px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Chair">Check-In Now (In Chair)</option>
                  </select>
                </div>

                <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
                  Save Booking
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
