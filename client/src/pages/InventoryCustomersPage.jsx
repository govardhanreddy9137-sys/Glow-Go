import React, { useCallback, useEffect, useState } from 'react';
import {
  Package,
  Users,
  Plus,
  AlertTriangle,
  RefreshCw,
  History,
  ArrowLeftRight,
  MessageCircle,
  Ticket,
  Trash2,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function InventoryCustomersPage() {
  const { activeBranchId, writableBranchId, user, branches } = useAuth();
  const [tab, setTab] = useState('inventory'); // 'inventory' | 'vouchers' | 'customers'
  const [inventory, setInventory] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [custHistory, setCustHistory] = useState(null);

  const [invForm, setInvForm] = useState({
    name: '',
    category: 'Skincare Consumables',
    quantity: '10',
    unit: 'units',
    reorderLevel: '5',
    costPrice: '500',
    supplierName: '',
    supplierPhone: '',
    logExpense: true,
  });

  const [voucherForm, setVoucherForm] = useState({
    title: '',
    voucherType: 'Glow Pass',
    customerName: '',
    customerPhone: '',
    totalValue: '5000',
    sessionsTotal: '4',
    expiresAt: '2027-06-30',
  });

  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    birthday: '',
    anniversary: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [inv, vou, cust] = await Promise.all([
        apiRequest(`/inventory?branchId=${activeBranchId}`),
        apiRequest(`/vouchers?branchId=${activeBranchId}`),
        apiRequest(`/customers?branchId=${activeBranchId}`),
      ]);
      setInventory(inv);
      setVouchers(vou);
      setCustomers(cust);
    } catch (err) {
      console.error(err);
    }
  }, [activeBranchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddInventory = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/inventory', {
        method: 'POST',
        body: JSON.stringify({ ...invForm, branchId: writableBranchId }),
      });
      setInvForm({
        name: '',
        category: 'Skincare Consumables',
        quantity: '10',
        unit: 'units',
        reorderLevel: '5',
        costPrice: '500',
        supplierName: '',
        supplierPhone: '',
        logExpense: true,
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRestock = async (item) => {
    const qty = window.prompt(`Add stock quantity for ${item.name} (${item.unit}):`, '5');
    if (!qty) return;
    const logExp = window.confirm('Also record purchase cost into Branch Expenses?');
    try {
      await apiRequest(`/inventory/${item.id}/restock`, {
        method: 'POST',
        body: JSON.stringify({ quantity: Number(qty), logExpense: logExp }),
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleTransfer = async (item) => {
    const targetBranch = item.branchId === 'nidadavole' ? 'tadepalligudem' : 'nidadavole';
    const qty = window.prompt(
      `Transfer ${item.name} from ${item.branchId} to ${targetBranch} (Available: ${item.quantity} ${item.unit}):`,
      '1'
    );
    if (!qty) return;
    try {
      await apiRequest('/inventory/transfer', {
        method: 'POST',
        body: JSON.stringify({ itemId: item.id, toBranchId: targetBranch, quantity: Number(qty) }),
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSupplierWhatsApp = (item) => {
    const raw = (item.supplierPhone || '').replace(/\D/g, '');
    const phone = raw || window.prompt(`Enter ${item.supplierName || 'Supplier'} WhatsApp number:`, '');
    if (!phone) return;
    const d = phone.replace(/\D/g, '');
    const intl = d.length === 10 ? `91${d}` : d;
    const msg = `✨ *GLOW & GO STUDIO — STOCK REORDER*\n🏢 Branch: ${item.branchId}\n📦 Item: ${item.name}\n📊 Current Stock: ${item.quantity} ${item.unit}\nPlease supply fresh stock at your earliest. Thank you!`;
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/vouchers', {
        method: 'POST',
        body: JSON.stringify({ ...voucherForm, branchId: writableBranchId }),
      });
      setVoucherForm({
        title: '',
        voucherType: 'Glow Pass',
        customerName: '',
        customerPhone: '',
        totalValue: '5000',
        sessionsTotal: '4',
        expiresAt: '2027-06-30',
      });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/customers', {
        method: 'POST',
        body: JSON.stringify({ ...custForm, branchId: writableBranchId }),
      });
      setCustForm({ name: '', phone: '', birthday: '', anniversary: '', notes: '' });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const viewHistory = async (custId) => {
    try {
      const res = await apiRequest(`/customers/${custId}/history`);
      setCustHistory(res);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Inventory, Glow Passes &amp; Studio Guests
          </h1>
          <p className="text-xs text-ivory/65">
            Branch stock transfers, supplier WhatsApp reorders, Bridal Glow Passes / Vouchers &amp; optional guest CRM.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('inventory')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              tab === 'inventory' ? 'gold-btn' : 'bg-white/5 text-ivory/75 border border-white/10'
            }`}
          >
            <Package className="w-3.5 h-3.5" /> Inventory
          </button>
          <button
            onClick={() => setTab('vouchers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              tab === 'vouchers' ? 'gold-btn' : 'bg-white/5 text-ivory/75 border border-white/10'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" /> Glow Passes ({vouchers.length})
          </button>
          <button
            onClick={() => setTab('customers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              tab === 'customers' ? 'gold-btn' : 'bg-white/5 text-ivory/75 border border-white/10'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Guests (Optional)
          </button>
        </div>
      </div>

      {tab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleAddInventory} className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-lg font-bold text-ivory flex items-center gap-2">
              <Plus className="w-4 h-4 text-champagne-400" /> Add Stock Item ({writableBranchId})
            </h2>
            <input
              required
              value={invForm.name}
              onChange={(e) => setInvForm({ ...invForm, name: e.target.value })}
              placeholder="Product / Consumable Name"
              className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={invForm.quantity}
                onChange={(e) => setInvForm({ ...invForm, quantity: e.target.value })}
                placeholder="Qty"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
              <input
                value={invForm.unit}
                onChange={(e) => setInvForm({ ...invForm, unit: e.target.value })}
                placeholder="Unit (bottles/kits)"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={invForm.costPrice}
                onChange={(e) => setInvForm({ ...invForm, costPrice: e.target.value })}
                placeholder="Unit Cost (₹)"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
              <input
                type="number"
                value={invForm.reorderLevel}
                onChange={(e) => setInvForm({ ...invForm, reorderLevel: e.target.value })}
                placeholder="Reorder Alert Qty"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={invForm.supplierName}
                onChange={(e) => setInvForm({ ...invForm, supplierName: e.target.value })}
                placeholder="Supplier Name"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
              <input
                value={invForm.supplierPhone}
                onChange={(e) => setInvForm({ ...invForm, supplierPhone: e.target.value })}
                placeholder="Supplier Mobile"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
            </div>
            <label className="flex items-center gap-2 text-ivory/75">
              <input
                type="checkbox"
                checked={invForm.logExpense}
                onChange={(e) => setInvForm({ ...invForm, logExpense: e.target.checked })}
                className="accent-champagne-500"
              />
              Auto-log purchase cost to Expenses
            </label>
            <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
              Save Stock Item
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {inventory.map((item) => {
              const low = Number(item.quantity) <= Number(item.reorderLevel);
              return (
                <div key={item.id} className="glass-card-3d p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-ivory">{item.name}</span>
                      {low && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30 text-[10px] flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Low Stock
                        </span>
                      )}
                    </div>
                    <p className="text-ivory/60 mt-0.5">
                      {item.category} · {item.branchId} {item.supplierName ? `· Supplier: ${item.supplierName}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-right mr-2">
                      <p className="font-bold text-sm text-champagne-200">
                        {item.quantity} {item.unit}
                      </p>
                      <p className="text-[11px] text-ivory/55">Cost: {formatINR(item.costPrice)}</p>
                    </div>
                    <button
                      onClick={() => handleRestock(item)}
                      className="px-3 py-2 rounded-xl bg-champagne-500/20 hover:bg-champagne-500/30 border border-champagne-400/35 text-champagne-100 font-semibold flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Restock
                    </button>
                    {user?.role === 'superadmin' && branches.length > 1 && (
                      <button
                        onClick={() => handleTransfer(item)}
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-ivory font-semibold flex items-center gap-1"
                        title="Transfer stock to other branch"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-champagne-300" /> Transfer
                      </button>
                    )}
                    <button
                      onClick={() => handleSupplierWhatsApp(item)}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 font-semibold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Reorder
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'vouchers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleCreateVoucher} className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-lg font-bold text-ivory flex items-center gap-2">
              <Ticket className="w-4 h-4 text-champagne-400" /> Issue Glow Pass / Voucher ({writableBranchId})
            </h2>
            <input
              required
              value={voucherForm.title}
              onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
              placeholder="Pass Title (e.g. Pre-Bridal 4-Sitting Pass)"
              className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
            />
            <select
              value={voucherForm.voucherType}
              onChange={(e) => setVoucherForm({ ...voucherForm, voucherType: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
            >
              <option value="Glow Pass">VIP Glow Pass</option>
              <option value="Bridal Installment">Bridal Installment Plan</option>
              <option value="Gift Voucher">Luxury Gift Voucher</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min="100"
                value={voucherForm.totalValue}
                onChange={(e) => setVoucherForm({ ...voucherForm, totalValue: e.target.value })}
                placeholder="Value (₹)"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
              <input
                type="number"
                min="1"
                value={voucherForm.sessionsTotal}
                onChange={(e) => setVoucherForm({ ...voucherForm, sessionsTotal: e.target.value })}
                placeholder="Sessions"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={voucherForm.customerName}
                onChange={(e) => setVoucherForm({ ...voucherForm, customerName: e.target.value })}
                placeholder="Guest Name (optional)"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
              <input
                value={voucherForm.customerPhone}
                onChange={(e) => setVoucherForm({ ...voucherForm, customerPhone: e.target.value })}
                placeholder="Mobile (optional)"
                className="px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
              />
            </div>
            <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
              Generate Pass Code
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {vouchers.map((v) => (
              <div key={v.id} className="glass-card-3d p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-champagne-500/20 border border-champagne-400/40 text-champagne-200 font-bold">
                      {v.code}
                    </span>
                    <span className="text-[10px] uppercase text-ivory/60">{v.voucherType} · {v.branchId}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v.status === 'Active' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-ivory/50'}`}>
                      {v.status}
                    </span>
                  </div>
                  <p className="font-bold text-sm text-ivory mt-1">{v.title}</p>
                  <p className="text-ivory/60">
                    {v.customerName}{v.customerPhone ? ` · ${v.customerPhone}` : ''} · Sessions: {v.sessionsUsed}/{v.sessionsTotal}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="font-display text-xl font-bold text-champagne-300">{formatINR(v.remainingBalance)}</p>
                    <p className="text-[10px] text-ivory/50">of {formatINR(v.totalValue)}</p>
                  </div>
                  {v.customerPhone && (
                    <button
                      onClick={() => {
                        const d = v.customerPhone.replace(/\D/g, '');
                        const intl = d.length === 10 ? `91${d}` : d;
                        const msg = `✨ *GLOW & GO STUDIO — ${v.voucherType.toUpperCase()}*\n🎟️ Code: *${v.code}*\n💆🏻‍♀️ Plan: ${v.title}\n💰 Remaining Balance: ₹${v.remainingBalance}\nPresent this code at billing to redeem! 💖`;
                        window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                      }}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 font-semibold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleAddCustomer} className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-lg font-bold text-ivory">
              Optional Guest Registration
            </h2>
            <p className="text-ivory/55">
              Walk-in billing never requires registration. Use this only if a guest wants a VIP profile.
            </p>
            <input
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              placeholder="Guest Name"
              className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
            />
            <input
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
              placeholder="Mobile Number"
              className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-ivory/60 mb-1">Birthday (Optional)</label>
                <input
                  type="date"
                  value={custForm.birthday}
                  onChange={(e) => setCustForm({ ...custForm, birthday: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
              <div>
                <label className="block text-[10px] text-ivory/60 mb-1">Anniversary (Optional)</label>
                <input
                  type="date"
                  value={custForm.anniversary}
                  onChange={(e) => setCustForm({ ...custForm, anniversary: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-velvet border border-white/15 text-ivory"
                />
              </div>
            </div>
            <input
              value={custForm.notes}
              onChange={(e) => setCustForm({ ...custForm, notes: e.target.value })}
              placeholder="Preferences / Notes"
              className="w-full px-3 py-2.5 rounded-xl bg-velvet border border-white/15 text-ivory"
            />
            <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
              Register Guest
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {customers.map((c) => {
              const todayMD = new Date().toISOString().slice(5, 10);
              const isBday = c.birthday && c.birthday.slice(5, 10) === todayMD;
              const isAnniv = c.anniversary && c.anniversary.slice(5, 10) === todayMD;
              return (
                <div key={c.id} className={`glass-card-3d p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs ${isBday || isAnniv ? 'border-champagne-400/70' : ''}`}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-sm text-ivory">
                        {c.name} <span className="text-[11px] text-champagne-300">({c.customerCode})</span>
                      </p>
                      {isBday && (
                        <span className="px-2 py-0.5 rounded-full bg-blush-400/20 border border-blush-300/40 text-blush-200 text-[10px] font-bold">
                          🎂 Birthday Today!
                        </span>
                      )}
                      {isAnniv && (
                        <span className="px-2 py-0.5 rounded-full bg-champagne-500/20 border border-champagne-400/40 text-champagne-200 text-[10px] font-bold">
                          💖 Anniversary Today!
                        </span>
                      )}
                    </div>
                    <p className="text-ivory/60 mt-0.5">
                      {c.phone || 'No mobile'} · {c.branchId}
                      {c.birthday ? ` · Bday: ${c.birthday}` : ''}
                      {c.anniversary ? ` · Anniv: ${c.anniversary}` : ''}
                      {c.notes ? ` · ${c.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-right mr-1">
                      <p className="font-bold text-champagne-200">{formatINR(c.totalSpent)}</p>
                      <p className="text-[11px] text-ivory/55">{c.visitsCount || 0} visits</p>
                    </div>
                    {c.phone && (c.birthday || c.anniversary) && (
                      <button
                        onClick={() => {
                          const d = c.phone.replace(/\D/g, '');
                          const intl = d.length === 10 ? `91${d}` : d;
                          const occasion = isAnniv ? 'Happy Anniversary 💖' : 'Happy Birthday 🎂';
                          const msg = `✨ *GLOW & GO BEAUTY STUDIO*\n\n${occasion}, *${c.name}*! 💐\nCelebrate with us and enjoy *15% OFF* on any Facial, Hair Spa or Bridal Makeover this week!\n\nBook your luxury slot today! ✨`;
                          window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                        }}
                        className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 font-semibold flex items-center gap-1"
                        title="Send 15% Off WhatsApp Wish"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Wish 15% Off
                      </button>
                    )}
                    <button
                      onClick={() => viewHistory(c.id)}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-ivory flex items-center gap-1"
                    >
                      <History className="w-3.5 h-3.5" /> History
                    </button>
                    {user?.role === 'superadmin' && (
                      <button
                        onClick={async () => {
                          if (!window.confirm(`Delete guest "${c.name}"?`)) return;
                          try {
                            await apiRequest(`/customers/${c.id}`, { method: 'DELETE' });
                            loadData();
                          } catch (err) {
                            alert(err.message);
                          }
                        }}
                        className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/25 border border-rose-400/30 text-rose-300"
                        title="Delete Guest (Super Admin)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {custHistory && (
              <div className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-champagne-200">
                    Visit History: {custHistory.customer.name}
                  </h4>
                  <button onClick={() => setCustHistory(null)} className="text-rose-300">
                    Close
                  </button>
                </div>
                {custHistory.bills.length === 0 ? (
                  <p className="text-ivory/55">No bills linked yet.</p>
                ) : (
                  custHistory.bills.map((b) => (
                    <div key={b.id} className="flex justify-between p-2 rounded-xl bg-white/5">
                      <span>{b.billNo} · {formatDateTime(b.createdAt)}</span>
                      <span className="font-bold text-champagne-200">{formatINR(b.totalAmount)}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
