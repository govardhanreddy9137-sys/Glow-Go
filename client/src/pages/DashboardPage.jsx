import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp,
  TrendingDown,
  Sparkles,
  Wallet,
  Receipt,
  ArrowUpRight,
  Building2,
  Camera,
  Upload,
  X,
  Plus,
  CheckCircle2,
  Power,
  MessageCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';
import { Donut3DScene, Revenue3DBarScene, Tilt3DCard } from '../components/3d/StudioScene3D';

const SERVICE_CATEGORIES = [
  'Makeup Services',
  'Bridal Packages',
  'Hair Services',
  'Skin & Facial',
  'Nail & Hand Care',
  'Beauty & Grooming',
  'Studio Products',
];

const PRESET_PHOTOS = [
  { label: 'Bridal Makeup', url: '/images/services/bridal-makeup.jpg' },
  { label: 'Party / HD Makeup', url: '/images/services/party-makeup.jpg' },
  { label: 'Hair Spa & Styling', url: '/images/services/hair-services.jpg' },
  { label: '24K Gold Facial', url: '/images/services/skin-facial.jpg' },
  { label: 'Gel Nail Art', url: '/images/services/nail-care.jpg' },
  { label: 'Bridal Package', url: '/images/services/bridal-package.jpg' },
  { label: 'Studio Products', url: '/images/services/studio-products.jpg' },
];

export default function DashboardPage() {
  const { activeBranchId, writableBranchId, user, switchBranch, toggleBranchStatus, activeBranchObj } = useAuth();
  const [data, setData] = useState(null);
  const [services, setServices] = useState([]);
  const [recentBills, setRecentBills] = useState([]);
  const [loading, setLoading] = useState(true);

  // Admin "Add Photo + Service" Modal right from Dashboard
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoToast, setPhotoToast] = useState('');
  const [photoForm, setPhotoForm] = useState({
    name: '',
    category: 'Makeup Services',
    price: '',
    durationMins: '60',
    description: '',
    image: '/images/services/bridal-makeup.jpg',
  });

  const loadAll = useCallback(async () => {
    try {
      const [ana, svcs, bills] = await Promise.all([
        apiRequest(`/analytics?branchId=${activeBranchId}`),
        apiRequest(`/services?branchId=${activeBranchId}&activeOnly=true`),
        apiRequest(`/bills?branchId=${activeBranchId}`),
      ]);
      setData(ana);
      setServices(svcs);
      setRecentBills(bills.slice(0, 5));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const socket = getSocket();
    const handler = () => loadAll();
    socket.on('studio:update', handler);
    return () => socket.off('studio:update', handler);
  }, [loadAll]);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiRequest('/services/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: reader.result, filename: file.name }),
        });
        setPhotoForm((prev) => ({ ...prev, image: res.url }));
      } catch (err) {
        alert(err.message || 'Photo upload failed');
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveServicePhoto = async (e) => {
    e.preventDefault();
    try {
      const created = await apiRequest('/services', {
        method: 'POST',
        body: JSON.stringify({
          ...photoForm,
          branchId: writableBranchId,
          itemType: photoForm.category === 'Studio Products' ? 'product' : 'service',
        }),
      });
      setPhotoModalOpen(false);
      setPhotoForm({
        name: '',
        category: 'Makeup Services',
        price: '',
        durationMins: '60',
        description: '',
        image: '/images/services/bridal-makeup.jpg',
      });
      setPhotoToast(`Added "${created.name}" with photo to ${activeBranchObj?.shortName || writableBranchId}!`);
      setTimeout(() => setPhotoToast(''), 4000);
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const s = data?.summary || {};
  const isPositiveGrowth = Number(s.growthPercent || 0) >= 0;
  const profitMarginPct = s.netSales > 0 ? Math.max(0, Math.min(100, Math.round((s.netOperatingProfit / s.netSales) * 100))) : 0;

  const handleSendOwnerWhatsApp = () => {
    const branchLines = (data?.branchComparison || [])
      .map((b) => `🏢 *${b.name}:* Today ₹${Number(b.todayRevenue || 0).toLocaleString('en-IN')} | Net Sales ₹${Number(b.revenue || 0).toLocaleString('en-IN')} | Profit ₹${Number(b.profit || 0).toLocaleString('en-IN')}`)
      .join('\n');
    const msg = [
      '✨ *GLOW & GO STUDIO — OWNER DAILY SUMMARY*',
      `📅 Date: ${new Date().toLocaleDateString('en-IN')}`,
      '',
      `💰 *Today's Revenue:* ₹${Number(s.todayRevenue || 0).toLocaleString('en-IN')}`,
      `📈 *Month Net Sales:* ₹${Number(s.monthRevenue || 0).toLocaleString('en-IN')}`,
      `🧾 *Operating Expenses:* ₹${Number(s.totalExpenses || 0).toLocaleString('en-IN')}`,
      `✅ *Net Operating Profit:* ₹${Number(s.netOperatingProfit || 0).toLocaleString('en-IN')}`,
      '',
      branchLines,
    ].join('\n');
    const phone = window.prompt('Enter Owner WhatsApp mobile number (or leave blank to pick contact in WhatsApp):', '');
    if (phone === null) return;
    const digits = phone.replace(/\D/g, '');
    const base = digits.length >= 10
      ? `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=`
      : 'https://wa.me/?text=';
    window.open(`${base}${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Executive Obsidian-Gold Title Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] text-champagne-400 font-semibold">
            GLOW &amp; GO EXECUTIVE PORTAL
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-bold gold-gradient-text tracking-wide mt-0.5">
            {activeBranchId === 'all'
              ? 'BUSINESS OVERVIEW'
              : `${activeBranchId.toUpperCase()} STUDIO OVERVIEW`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleSendOwnerWhatsApp}
            className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2 transition"
          >
            <MessageCircle className="w-4 h-4" /> Owner Daily WhatsApp
          </button>
          <button
            onClick={() => setPhotoModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[#16161d] hover:bg-[#1e1e28] border border-champagne-400/50 text-champagne-200 text-xs font-bold flex items-center gap-2 transition shadow-gold"
          >
            <Camera className="w-4 h-4 text-champagne-400" /> Add Service Photo
          </button>
          <Link
            to="/billing"
            className="gold-btn px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2"
          >
            <Receipt className="w-4 h-4" /> New Bill <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {photoToast && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {photoToast}
        </div>
      )}

      {/* Live Studio Floor Strip */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-champagne-500/15 border border-champagne-400/40 flex items-center justify-center text-champagne-300 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-champagne-200">
              Bridal Bookings &amp; Live Studio Chairs
            </p>
            <p className="text-[11px] text-ivory/65">
              Schedule bridal appointments, check guests into studio chairs &amp; send straight to billing.
            </p>
          </div>
        </div>
        <Link
          to="/appointments"
          className="px-4 py-2 rounded-xl bg-[#16161d] hover:bg-champagne-500 hover:text-obsidian border border-champagne-400/45 text-champagne-200 text-xs font-bold transition whitespace-nowrap self-start sm:self-auto"
        >
          Open Bridal Calendar &amp; Chairs →
        </Link>
      </div>

      {/* TOP ROW: Featured Services Gallery Cards (Like Image 1 "Active Projects" + Photos!) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ivory/85">
            Featured Ladies Services &amp; Photos ({services.length})
          </h2>
          <Link to="/billing" className="text-xs text-champagne-300 hover:underline flex items-center gap-1">
            View All &amp; Bill <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {services.slice(0, 4).map((svc) => (
            <Tilt3DCard key={svc.id} className="overflow-hidden flex flex-col justify-between">
              <div className="relative h-36 w-full overflow-hidden bg-[#14141a]">
                <img
                  src={svc.image || '/images/services/bridal-makeup.jpg'}
                  alt={svc.name}
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0f] via-transparent to-black/30" />
                <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 border border-champagne-400/40 text-[10px] font-semibold text-champagne-200">
                  ● {svc.category}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-sm text-champagne-100 uppercase tracking-wide line-clamp-1">
                    {svc.name}
                  </h3>
                  <p className="text-[11px] text-ivory/60 mt-1 line-clamp-2">
                    {svc.description || 'Signature Glow & Go Studio ladies treatment'}
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-champagne-500/15 flex items-center justify-between">
                  <span className="font-display text-xl font-bold text-champagne-300">
                    {formatINR(svc.price)}
                  </span>
                  <Link
                    to="/billing"
                    className="px-3 py-1 rounded-lg bg-[#1b1b24] hover:bg-champagne-500 hover:text-obsidian border border-champagne-500/35 text-[11px] font-bold text-champagne-200 transition"
                  >
                    BILL NOW
                  </Link>
                </div>
              </div>
            </Tilt3DCard>
          ))}
        </div>
      </div>

      {/* KPI METRICS + GOLD PROGRESS RING ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Tilt3DCard className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] text-ivory/55 uppercase tracking-wider">Today&apos;s Revenue</p>
              <p className="font-display text-3xl font-bold text-champagne-200 mt-1">
                {loading ? '...' : formatINR(s.todayRevenue)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-champagne-500/15 border border-champagne-400/35 flex items-center justify-center text-champagne-300">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-ivory/55">Yesterday: {formatINR(s.yesterdayRevenue)}</span>
            <span className={`inline-flex items-center gap-1 font-semibold ${isPositiveGrowth ? 'text-emerald-300' : 'text-rose-300'}`}>
              {isPositiveGrowth ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {s.growthPercent || 0}%
            </span>
          </div>
        </Tilt3DCard>

        <Tilt3DCard className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] text-ivory/55 uppercase tracking-wider">Net Sales (Month)</p>
              <p className="font-display text-3xl font-bold text-ivory mt-1">
                {loading ? '...' : formatINR(s.monthRevenue)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-champagne-500/15 border border-champagne-400/35 flex items-center justify-center text-champagne-300">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-ivory/55">
            <span>Week: {formatINR(s.weekRevenue)}</span>
            <span>Year: {formatINR(s.yearRevenue)}</span>
          </div>
        </Tilt3DCard>

        <Tilt3DCard className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] text-ivory/55 uppercase tracking-wider">Operating Expenses</p>
              <p className="font-display text-3xl font-bold text-rose-300 mt-1">
                {loading ? '...' : formatINR(s.totalExpenses)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-ivory/55">
            <span>Salaries Paid: {formatINR(s.salaryExpenses)}</span>
            <span>Pending: {formatINR(s.totalPending)}</span>
          </div>
        </Tilt3DCard>

        {/* Gold Circular Progress Card (Matching Image 1 "87% Progress") */}
        <Tilt3DCard className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-ivory/55 uppercase tracking-wider">Net Operating Profit</p>
            <p className={`font-display text-3xl font-bold mt-1 ${Number(s.netOperatingProfit) >= 0 ? 'text-champagne-300' : 'text-rose-300'}`}>
              {loading ? '...' : formatINR(s.netOperatingProfit)}
            </p>
            <p className="text-[11px] text-ivory/55 mt-1">Margin: {profitMarginPct}% · Tax: {formatINR(s.taxCollected)}</p>
          </div>
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="26" stroke="rgba(230,179,75,0.18)" strokeWidth="6" fill="none" />
              <circle
                cx="32"
                cy="32"
                r="26"
                stroke="#e6b34b"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${(profitMarginPct / 100) * 163.36} 163.36`}
              />
            </svg>
            <span className="absolute text-xs font-bold text-champagne-200">{profitMarginPct}%</span>
          </div>
        </Tilt3DCard>
      </div>

      {/* KEY METRICS GOLD WAVE GRAPH + 3D REVENUE PILLARS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-champagne-200">
                Key Metrics · Gold Revenue Wave
              </h2>
              <p className="text-xs text-ivory/60">7-day net sales vs operating expenses</p>
            </div>
            <Link to="/reports" className="gold-btn px-3.5 py-1.5 rounded-lg text-[11px]">
              VIEW REPORTS
            </Link>
          </div>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={s.dailyTrend || []}>
                <defs>
                  <linearGradient id="goldWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e6b34b" stopOpacity={0.65} />
                    <stop offset="95%" stopColor="#e6b34b" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="roseWave" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f4b6c2" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f4b6c2" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(230,179,75,0.08)" />
                <XAxis dataKey="label" stroke="#9b948e" fontSize={11} />
                <YAxis stroke="#9b948e" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101014',
                    border: '1px solid rgba(230,179,75,0.45)',
                    borderRadius: '12px',
                    color: '#fff8f3',
                  }}
                />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#f3c969" fill="url(#goldWave)" strokeWidth={3} />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#e88ba0" fill="url(#roseWave)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-champagne-200">
                Interactive 3D Revenue Pillars
              </h2>
              <p className="text-xs text-ivory/60">Drag to rotate · Three.js 3D bar engine</p>
            </div>
            <span className="text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full bg-champagne-500/15 text-champagne-200 border border-champagne-400/35">
              3D Live
            </span>
          </div>
          <Revenue3DBarScene data={s.dailyTrend || []} />
        </div>
      </div>

      {/* BRANCH COMPARISON, 3D DONUT & RECENT ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-ivory">3D Payment Mix</h3>
          <Donut3DScene data={s.paymentBreakdown || []} />
          <div className="grid grid-cols-3 gap-2">
            {(s.paymentBreakdown || []).map((pm) => (
              <div key={pm.name} className="p-2.5 rounded-xl bg-[#14141a] border border-champagne-500/20 text-center">
                <p className="text-[10px] uppercase text-ivory/55">{pm.name}</p>
                <p className="text-xs font-bold text-champagne-200 mt-0.5">{formatINR(pm.value)}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-ivory">Branch Control &amp; Status</h3>
            <span className="text-[10px] uppercase tracking-wider text-champagne-300/80">
              {user?.role === 'superadmin' ? 'Open / Shutdown' : 'Branch Live'}
            </span>
          </div>
          <div className="space-y-2.5">
            {(data?.branchComparison || []).map((br) => {
              const isOpen = br.isActive !== false;
              return (
                <Tilt3DCard key={br.branchId} className="p-3.5 space-y-2.5">
                  <div
                    onClick={() => user?.role === 'superadmin' && switchBranch(br.branchId)}
                    className={`flex items-center justify-between gap-2 ${user?.role === 'superadmin' ? 'cursor-pointer' : ''}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Building2 className={`w-5 h-5 ${isOpen ? 'text-champagne-400' : 'text-rose-400'}`} />
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-sm text-champagne-100">{br.name}</p>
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
                        <p className="text-[11px] text-ivory/55">{br.billsCount} Bills</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-sm text-champagne-300">{formatINR(br.revenue)}</p>
                      <p className="text-[11px] text-emerald-300">Profit: {formatINR(br.profit)}</p>
                    </div>
                  </div>

                  {user?.role === 'superadmin' && (
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        await toggleBranchStatus(br.branchId, !isOpen);
                        loadAll();
                      }}
                      className={`w-full py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border transition ${
                        isOpen
                          ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-400/35 text-rose-200'
                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/40 text-emerald-200'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {isOpen ? `Shutdown ${br.name}` : `Open ${br.name}`}
                    </button>
                  )}
                </Tilt3DCard>
              );
            })}
          </div>
          {data?.branchComparison?.length > 1 && (
            <div className="w-full h-32 pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.branchComparison}>
                  <XAxis dataKey="name" stroke="#9b948e" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#101014', border: '1px solid #e6b34b', borderRadius: '10px' }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#e6b34b" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="profit" name="Profit" fill="#f4b6c2" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-ivory">Recent Activity</h3>
            <Link to="/transactions" className="text-xs text-champagne-300 hover:underline">
              All Bills
            </Link>
          </div>
          <div className="space-y-2.5">
            {recentBills.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-2xl bg-[#14141a] border border-white/10 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-champagne-200 truncate">
                    {b.billNo} · {b.customerName || 'Walk-in'}
                  </p>
                  <p className="text-[10px] text-ivory/50 truncate">
                    {b.branchId} · {formatDateTime(b.createdAt)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-ivory">{formatINR(b.totalAmount)}</p>
                  <p className="text-[10px] text-emerald-300">{b.paymentMethod}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ADMIN ADD SERVICE PHOTO MODAL */}
      <AnimatePresence>
        {photoModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="w-full max-w-lg glass-panel rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-champagne-500/20">
                <div>
                  <h3 className="font-display text-2xl font-bold gold-gradient-text">
                    Add Ladies Service &amp; Photo
                  </h3>
                  <p className="text-[11px] text-ivory/60">
                    Upload a real photo or pick a studio preset — displays immediately in Admin &amp; Billing!
                  </p>
                </div>
                <button onClick={() => setPhotoModalOpen(false)} className="p-1.5 rounded-lg bg-white/5">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveServicePhoto} className="space-y-3.5 text-xs">
                {/* Live Photo Preview + Upload Button */}
                <div className="space-y-2">
                  <div className="relative h-44 w-full rounded-2xl overflow-hidden border border-champagne-400/40 bg-[#14141a]">
                    <img
                      src={photoForm.image}
                      alt="Service preview"
                      className="w-full h-full object-cover"
                    />
                    <label className="absolute bottom-3 right-3 gold-btn px-3.5 py-2 rounded-xl text-xs cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Quick Studio Photo Presets */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {PRESET_PHOTOS.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => setPhotoForm({ ...photoForm, image: p.url })}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] whitespace-nowrap transition ${
                          photoForm.image === p.url
                            ? 'bg-champagne-500/25 border-champagne-400 text-champagne-100 font-bold'
                            : 'bg-[#14141a] border-white/10 text-ivory/65'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-ivory/75 mb-1">Service / Product Name *</label>
                  <input
                    required
                    value={photoForm.name}
                    onChange={(e) => setPhotoForm({ ...photoForm, name: e.target.value })}
                    placeholder="e.g. Signature South Indian Bridal Makeup"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory focus:outline-none focus:border-champagne-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-ivory/75 mb-1">Category</label>
                    <select
                      value={photoForm.category}
                      onChange={(e) => setPhotoForm({ ...photoForm, category: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    >
                      {SERVICE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-ivory/75 mb-1">Price (₹) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={photoForm.price}
                      onChange={(e) => setPhotoForm({ ...photoForm, price: e.target.value })}
                      placeholder="2500"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-ivory/75 mb-1">Description</label>
                  <textarea
                    rows="2"
                    value={photoForm.description}
                    onChange={(e) => setPhotoForm({ ...photoForm, description: e.target.value })}
                    placeholder="Short luxury service description..."
                    className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                </div>

                <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm flex items-center justify-center gap-2">
                  <Plus className="w-4 h-4" /> Save Photo &amp; Service to {activeBranchObj?.shortName || writableBranchId}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
