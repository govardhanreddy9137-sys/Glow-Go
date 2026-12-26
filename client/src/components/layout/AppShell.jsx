import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home,
  Sparkles,
  Calendar,
  Receipt,
  Users,
  Wallet,
  Package,
  BarChart3,
  LogOut,
  Menu,
  X,
  Building2,
  Crown,
  Plus,
  Bell,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { apiRequest } from '../../lib/api';
import { getSocket } from '../../lib/socket';

const NAV_ITEMS = [
  { to: '/', label: 'Home Overview', icon: Home },
  { to: '/billing', label: 'Services & Billing', icon: Sparkles, badgeCart: true },
  { to: '/appointments', label: 'Bridal Bookings', icon: Calendar },
  { to: '/transactions', label: 'Bills & Closing', icon: Receipt },
  { to: '/staff', label: 'Staff & Payroll', icon: Users },
  { to: '/expenses', label: 'Expenses & Profit', icon: Wallet },
  { to: '/inventory', label: 'Stock & Guests', icon: Package },
  { to: '/reports', label: 'Reports & Admin', icon: BarChart3 },
];

export default function AppShell({ children }) {
  const { user, branches, activeBranchId, switchBranch, logout } = useAuth();
  const { totalItemsCount } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([
    {
      id: 'welcome',
      title: 'Live Studio Stream Active',
      message: 'Real-time billing, bookings & branch alerts connected.',
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      unread: false,
    },
  ]);
  const location = useLocation();

  const fetchNotifications = useCallback(() => {
    if (!user) return;
    apiRequest(`/customers/celebrations?branchId=${activeBranchId}`)
      .then((res) => {
        const alerts = [];
        for (const c of res?.yesterday || []) {
          alerts.push({
            id: `cel-yst-${c.id}`,
            title: `Yesterday: ${c.occasion} (${c.branchId})`,
            message: `${c.name}'s ${c.occasion} was yesterday — send a belated 15% OFF offer!`,
            time: 'Yesterday',
            phone: c.phone,
            guestName: c.name,
            occasion: c.occasion,
            unread: true,
          });
        }
        for (const c of res?.today || []) {
          alerts.push({
            id: `cel-tdy-${c.id}`,
            title: `Today: ${c.occasion} (${c.branchId})`,
            message: `${c.name}'s ${c.occasion} is TODAY!`,
            time: 'Today',
            phone: c.phone,
            guestName: c.name,
            occasion: c.occasion,
            unread: true,
          });
        }
        for (const c of res?.tomorrow || []) {
          alerts.push({
            id: `cel-tmr-${c.id}`,
            title: `Tomorrow: ${c.occasion} (${c.branchId})`,
            message: `${c.name}'s ${c.occasion} is tomorrow! Send a 15% OFF offer.`,
            time: '1 day before',
            phone: c.phone,
            guestName: c.name,
            occasion: c.occasion,
            unread: true,
          });
        }
        for (const act of res?.recentActivity || []) {
          alerts.push({
            id: act.id,
            title: act.title,
            message: act.message,
            time: act.time,
            unread: false,
          });
        }
        if (alerts.length > 0) {
          setNotifications((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const fresh = alerts.filter((a) => !existingIds.has(a.id));
            if (fresh.length === 0) return prev;
            return [...fresh, ...prev].slice(0, 30);
          });
        }
      })
      .catch(() => {});
  }, [user, activeBranchId]);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 30000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  useEffect(() => {
    const socket = getSocket();
    const onUpdate = (ev) => {
      const title = ev?.title || `Studio Update (${ev?.type || 'live'})`;
      const message = ev?.message || `Branch: ${ev?.branchId || 'all'}`;
      setNotifications((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          title,
          message,
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          unread: true,
        },
        ...(ev?.lowStockAlerts || []).map((alertText, idx) => ({
          id: `low-${Date.now()}-${idx}`,
          title: 'Low Stock Alert',
          message: alertText,
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          unread: true,
        })),
        ...prev,
      ].slice(0, 20));
    };
    const onBranchStatus = (ev) => {
      setNotifications((prev) => [
        {
          id: `br-${Date.now()}`,
          title: `Branch ${ev?.isActive ? 'Opened' : 'Shut Down'}`,
          message: `${ev?.branchId} is now ${ev?.isActive ? 'OPEN' : 'SHUT DOWN'}`,
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          unread: true,
        },
        ...prev,
      ].slice(0, 20));
    };
    socket.on('studio:update', onUpdate);
    socket.on('studio:branch_status', onBranchStatus);
    return () => {
      socket.off('studio:update', onUpdate);
      socket.off('studio:branch_status', onBranchStatus);
    };
  }, []);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const lockedClosedBranch =
    user?.role !== 'superadmin' &&
    branches.length > 0 &&
    branches[0]?.isActive === false;

  if (lockedClosedBranch) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#070709] text-ivory flex items-center justify-center p-4">
        <div className="glass-panel rounded-3xl p-7 max-w-md w-full text-center space-y-4 border-rose-400/40">
          <img
            src="/glow-and-go-logo.jpg"
            alt="Glow & Go"
            className="w-20 h-20 rounded-full object-cover border-2 border-champagne-400 mx-auto"
          />
          <span className="inline-block px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-bold uppercase tracking-widest">
            Branch Shut Down
          </span>
          <h1 className="font-display text-2xl font-bold gold-gradient-text">
            {branches[0]?.shortName} Branch Is Closed
          </h1>
          <p className="text-xs text-ivory/70 leading-relaxed">
            This branch has been temporarily shut down by the Main Super Admin. Once reopened, access will restore automatically.
          </p>
          <button
            onClick={logout}
            className="w-full gold-btn py-3 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" /> Logout &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#070709] text-ivory flex flex-col lg:flex-row">
      {/* Subtle Architectural Gold Grid & Glow Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #e6b34b 1px, transparent 1px), linear-gradient(to bottom, #e6b34b 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="absolute -top-44 left-1/4 w-[460px] h-[460px] rounded-full bg-champagne-500/10 blur-[150px]" />
        <div className="absolute bottom-0 right-1/5 w-[420px] h-[420px] rounded-full bg-champagne-400/8 blur-[150px]" />
      </div>

      {/* DESKTOP SIDEBAR */}
      <aside className="no-print hidden lg:flex lg:w-64 xl:w-72 shrink-0 flex-col border-r border-champagne-500/20 bg-[#0b0b0f]/95 backdrop-blur-xl z-20 sticky top-0 h-[100dvh]">
        <div className="p-5 border-b border-champagne-500/15">
          <div className="flex items-center gap-3">
            <img
              src="/glow-and-go-logo.jpg"
              alt="Glow & Go Beauty Studio"
              className="w-12 h-12 rounded-2xl object-cover border border-champagne-400/50 shadow-gold shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold tracking-wide gold-gradient-text truncate">
                GLOW &amp; GO
              </h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-champagne-300/75 truncate">
                Ladies Beauty Studio
              </p>
            </div>
          </div>

          <div className="mt-4">
            {user?.role === 'superadmin' ? (
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-champagne-300/80">
                  <Crown className="w-3 h-3" /> Super Admin Branch
                </label>
                <select
                  value={activeBranchId}
                  onChange={(e) => switchBranch(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-champagne-500/35 text-xs font-semibold text-champagne-100 focus:outline-none focus:border-champagne-400"
                >
                  <option value="all">All Branches (Combined)</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.shortName} Branch
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#14141a] border border-champagne-500/30 text-xs">
                <Building2 className="w-4 h-4 text-champagne-400 shrink-0" />
                <span className="font-semibold text-champagne-100 truncate">
                  {branches[0]?.shortName || user?.branchId} Branch
                </span>
              </div>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-champagne-500/25 via-champagne-500/12 to-transparent text-champagne-200 border border-champagne-400/50 shadow-gold'
                      : 'text-ivory/65 hover:text-ivory hover:bg-white/5 border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0 text-champagne-400" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badgeCart && totalItemsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-champagne-400 text-obsidian">
                    {totalItemsCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-champagne-500/15">
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#131319] border border-champagne-500/20">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ivory truncate">{user?.name}</p>
              <p className="text-[10px] uppercase tracking-wider text-champagne-300/80">
                {user?.role === 'superadmin' ? 'Main Super Admin' : 'Branch Admin'}
              </p>
            </div>
            <button
              onClick={logout}
              className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-ivory/75 hover:text-rose-300 transition shrink-0"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE TOP HEADER */}
      <header className="no-print lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-2.5 bg-[#0b0b0f]/95 backdrop-blur-xl border-b border-champagne-500/25">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/glow-and-go-logo.jpg"
            alt="Glow & Go"
            className="w-9 h-9 rounded-xl object-cover border border-champagne-400/50 shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold gold-gradient-text leading-tight truncate">
              GLOW &amp; GO
            </h1>
            <p className="text-[10px] text-champagne-200/75 truncate">
              {activeBranchId === 'all'
                ? 'All Branches'
                : branches.find((b) => b.id === activeBranchId)?.shortName || activeBranchId}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user?.role === 'superadmin' && (
            <select
              value={activeBranchId}
              onChange={(e) => switchBranch(e.target.value)}
              className="px-2 py-1.5 rounded-lg bg-[#14141a] border border-champagne-500/35 text-[11px] font-semibold text-champagne-100 max-w-[115px]"
            >
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.shortName}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-xl bg-[#14141a] border border-champagne-500/30 text-champagne-200"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* MOBILE DRAWER */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              onClick={(e) => e.stopPropagation()}
              className="ml-auto w-72 max-w-[85vw] h-full bg-[#0b0b0f] border-l border-champagne-500/25 p-5 flex flex-col"
            >
              <div className="flex items-center justify-between pb-4 border-b border-champagne-500/15">
                <div className="flex items-center gap-2">
                  <img
                    src="/glow-and-go-logo.jpg"
                    alt="Glow & Go"
                    className="w-8 h-8 rounded-lg object-cover border border-champagne-400/40"
                  />
                  <span className="font-display text-lg font-bold gold-gradient-text">GLOW &amp; GO</span>
                </div>
                <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-lg bg-white/5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 py-4 space-y-1.5 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                          isActive
                            ? 'bg-champagne-500/20 text-champagne-200 border border-champagne-400/50'
                            : 'text-ivory/75 hover:bg-white/5'
                        }`
                      }
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-champagne-400" />
                        {item.label}
                      </span>
                      {item.badgeCart && totalItemsCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-champagne-400 text-obsidian">
                          {totalItemsCount}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
              <div className="pt-4 border-t border-champagne-500/15 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{user?.name}</p>
                  <p className="text-[10px] text-champagne-300/80">{user?.email}</p>
                </div>
                <button
                  onClick={logout}
                  className="px-3 py-2 rounded-xl bg-rose-500/20 text-rose-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" /> Exit
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN CONTENT VIEWPORT */}
      <div className="relative z-10 flex-1 min-w-0 w-full flex flex-col pb-20 lg:pb-6">
        {/* Desktop Executive Top Bar */}
        <div className="no-print hidden lg:flex items-center justify-between gap-4 px-6 py-3.5 border-b border-champagne-500/15 bg-[#0a0a0e]/85 backdrop-blur-md sticky top-0 z-20">
          <div className="flex items-center gap-3 text-xs text-ivory/65">
            <span className="px-2.5 py-1 rounded-full bg-champagne-500/15 border border-champagne-400/30 text-champagne-200 font-semibold">
              {activeBranchId === 'all'
                ? 'Combined Portal · Nidadavole & Tadepalligudem'
                : `Active Branch: ${branches.find((b) => b.id === activeBranchId)?.shortName || activeBranchId}`}
            </span>
            <span className="text-ivory/45">Skin · Hair · Makeup · Nails · Bridal</span>
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                fetchNotifications();
                setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
              }}
              className="relative p-2 rounded-xl bg-[#14141a] border border-champagne-500/20 text-champagne-300 hover:border-champagne-400/50 transition"
              title="Live Studio Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-champagne-400 text-obsidian text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  className="absolute right-0 top-12 w-80 glass-panel rounded-2xl p-3.5 z-50 space-y-2.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-champagne-500/20 pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-champagne-200">
                      Live Studio Alerts
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-ivory/60 hover:text-ivory"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {notifications.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-xl bg-[#14141a] border border-white/10 text-xs space-y-1">
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold text-champagne-200">{n.title}</span>
                          <span className="text-[10px] text-ivory/45 shrink-0">{n.time}</span>
                        </div>
                        <p className="text-[11px] text-ivory/70">{n.message}</p>
                        {n.phone && n.occasion && (
                          <button
                            onClick={() => {
                              const d = n.phone.replace(/\D/g, '');
                              const intl = d.length === 10 ? `91${d}` : d;
                              const msg = `✨ *GLOW & GO BEAUTY STUDIO*\n\nAdvance ${n.occasion === 'Anniversary' ? 'Anniversary 💖' : 'Birthday 🎂'} Wishes, *${n.guestName}*! 💐\nCelebrate with *15% OFF* on Facial, Hair Spa or Bridal Makeover this week!`;
                              window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                            }}
                            className="text-[10px] font-bold text-emerald-300 hover:underline"
                          >
                            Send 15% Off WhatsApp Wish →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#14141a] border border-champagne-500/25">
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-champagne-300 to-champagne-500 text-obsidian font-bold text-xs flex items-center justify-center">
                {user?.name?.[0] || 'G'}
              </div>
              <span className="text-xs font-medium text-ivory/90 max-w-[160px] truncate">{user?.name}</span>
            </div>
            <Link
              to="/billing"
              className="gold-btn px-4 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> New Quick Bill
            </Link>
            <button
              onClick={logout}
              className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>

        <main className="flex-1 w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 py-4 sm:py-6"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0b0b0f]/95 backdrop-blur-xl border-t border-champagne-500/25 safe-pb">
        <div className="grid grid-cols-5 gap-1 px-2 pt-1.5">
          {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[3], NAV_ITEMS[4]].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium transition ${
                    isActive ? 'text-champagne-300' : 'text-ivory/55'
                  }`
                }
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
                {item.badgeCart && totalItemsCount > 0 && (
                  <span className="absolute top-0.5 right-3 px-1.5 rounded-full text-[9px] font-bold bg-champagne-400 text-obsidian">
                    {totalItemsCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
