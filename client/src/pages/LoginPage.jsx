import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Mail, ArrowRight, Crown, MapPin, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LoginEmblem3D } from '../components/3d/StudioScene3D';

const QUICK_ROLES = [
  {
    label: 'Super Admin',
    sub: 'Both Branches',
    email: 'superadmin@glowandgo.studio',
    pass: 'Admin@123',
    icon: Crown,
  },
  {
    label: 'Nidadavole',
    sub: 'Branch 01',
    email: 'nidadavole@glowandgo.studio',
    pass: 'Glow@123',
    icon: MapPin,
  },
  {
    label: 'Tadepalligudem',
    sub: 'Branch 02',
    email: 'tadepalligudem@glowandgo.studio',
    pass: 'Glow@123',
    icon: MapPin,
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('superadmin@glowandgo.studio');
  const [password, setPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#070709] text-ivory flex items-center justify-center p-4 relative">
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #e6b34b 1px, transparent 1px), linear-gradient(to bottom, #e6b34b 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-champagne-500/12 rounded-full blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-champagne-400/10 rounded-full blur-[130px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 glass-panel rounded-3xl overflow-hidden"
      >
        {/* Left Official Logo + 3D Metallic Showcase */}
        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between bg-gradient-to-br from-[#141318] via-[#0b0b0f] to-[#070709] border-b lg:border-b-0 lg:border-r border-champagne-500/20">
          <div className="flex items-center gap-4">
            <img
              src="/glow-and-go-logo.jpg"
              alt="Glow & Go Beauty Studio"
              className="w-20 h-20 rounded-2xl object-cover border border-champagne-400/50 shadow-gold shrink-0"
            />
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold gold-gradient-text leading-tight">
                GLOW &amp; GO
              </h1>
              <p className="text-[11px] uppercase tracking-[0.22em] text-champagne-200/80">
                Skin · Hair · Makeup · Nails
              </p>
              <p className="text-xs text-ivory/60 mt-1">
                Exclusive Ladies Beauty Salon &amp; 3D Revenue Portal
              </p>
            </div>
          </div>

          <div className="h-52 sm:h-64 my-2">
            <LoginEmblem3D />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-[#14141a] border border-champagne-500/25">
              <p className="text-champagne-300 font-semibold">Branch 01</p>
              <p className="text-ivory/85 mt-0.5">Nidadavole Studio</p>
            </div>
            <div className="p-3 rounded-2xl bg-[#14141a] border border-champagne-500/25">
              <p className="text-champagne-300 font-semibold">Branch 02</p>
              <p className="text-ivory/85 mt-0.5">Tadepalligudem Studio</p>
            </div>
          </div>
        </div>

        {/* Right Sign In Form */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center bg-[#0c0c10]">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ivory">
            Executive Studio Sign In
          </h2>
          <p className="text-xs text-ivory/60 mt-1">
            Choose a branch/admin preset or enter your studio credentials.
          </p>

          <div className="grid grid-cols-3 gap-2 mt-5">
            {QUICK_ROLES.map((r) => {
              const Icon = r.icon;
              const selected = email === r.email;
              return (
                <button
                  key={r.email}
                  type="button"
                  onClick={() => {
                    setEmail(r.email);
                    setPassword(r.pass);
                    setError('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    selected
                      ? 'bg-champagne-500/20 border-champagne-400 text-champagne-100 shadow-gold'
                      : 'bg-[#14141a] border-white/10 text-ivory/70 hover:border-champagne-500/40'
                  }`}
                >
                  <Icon className="w-4 h-4 text-champagne-400 mb-1" />
                  <p className="text-[11px] font-bold truncate">{r.label}</p>
                  <p className="text-[10px] opacity-70 truncate">{r.sub}</p>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-ivory/75 mb-1.5">Studio Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-champagne-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#14141a] border border-champagne-500/25 text-sm text-ivory focus:outline-none focus:border-champagne-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-ivory/75 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-champagne-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#14141a] border border-champagne-500/25 text-sm text-ivory focus:outline-none focus:border-champagne-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-champagne-300/75 hover:text-champagne-200 transition"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full gold-btn py-3.5 rounded-xl flex items-center justify-center gap-2 text-sm disabled:opacity-60"
            >
              {submitting ? 'Entering Studio...' : 'Enter 3D Studio Portal'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
