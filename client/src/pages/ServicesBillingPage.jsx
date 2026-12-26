import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Edit3,
  Sparkles,
  ShoppingBag,
  UserPlus,
  UserCheck,
  Receipt,
  X,
  Percent,
  IndianRupee,
  Camera,
  Upload,
} from 'lucide-react';
import { apiRequest, formatINR } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Tilt3DCard } from '../components/3d/StudioScene3D';
import ReceiptModal3D from '../components/receipt/ReceiptModal3D';

const CATEGORIES = [
  'All',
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
  { label: 'Party Makeup', url: '/images/services/party-makeup.jpg' },
  { label: 'Hair Services', url: '/images/services/hair-services.jpg' },
  { label: '24K Facial', url: '/images/services/skin-facial.jpg' },
  { label: 'Nail Art', url: '/images/services/nail-care.jpg' },
  { label: 'Grooming', url: '/images/services/beauty-grooming.jpg' },
  { label: 'Bridal Pack', url: '/images/services/bridal-package.jpg' },
  { label: 'Products', url: '/images/services/studio-products.jpg' },
];

function defaultImgForCat(cat) {
  const map = {
    'Makeup Services': '/images/services/party-makeup.jpg',
    'Bridal Packages': '/images/services/bridal-package.jpg',
    'Hair Services': '/images/services/hair-services.jpg',
    'Skin & Facial': '/images/services/skin-facial.jpg',
    'Nail & Hand Care': '/images/services/nail-care.jpg',
    'Beauty & Grooming': '/images/services/beauty-grooming.jpg',
    'Studio Products': '/images/services/studio-products.jpg',
  };
  return map[cat] || '/images/services/party-makeup.jpg';
}

export default function ServicesBillingPage() {
  const { writableBranchId, activeBranchObj, branches, activeBranchId, switchBranch, toggleBranchStatus, user } = useAuth();
  const { items, bookingMeta, addItem, updateQty, removeItem, clearCart, subtotal, totalItemsCount } = useCart();

  const [services, setServices] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [mobileView, setMobileView] = useState('services');

  // Optional customer details - Walk-in by default
  const [showCustomerFields, setShowCustomerFields] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerBirthday, setCustomerBirthday] = useState('');
  const [customerAnniversary, setCustomerAnniversary] = useState('');
  const [discountType, setDiscountType] = useState('fixed');
  const [discountValue, setDiscountValue] = useState('');
  const [gstRate, setGstRate] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [isPartialPayment, setIsPartialPayment] = useState(false);
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [selectedStaffName, setSelectedStaffName] = useState('');
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherMsg, setVoucherMsg] = useState('');
  const [submittingBill, setSubmittingBill] = useState(false);
  const [billError, setBillError] = useState('');

  const [receiptData, setReceiptData] = useState(null);

  // Add/Edit Service + Photo Modal
  const [serviceModal, setServiceModal] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [svcForm, setSvcForm] = useState({
    name: '',
    category: 'Makeup Services',
    itemType: 'service',
    price: '',
    durationMins: '45',
    description: '',
    image: '/images/services/bridal-makeup.jpg',
  });

  const loadData = useCallback(async () => {
    try {
      const [svcs, stf] = await Promise.all([
        apiRequest(`/services?branchId=${writableBranchId}&activeOnly=true`),
        apiRequest(`/staff?branchId=${writableBranchId}`),
      ]);
      setServices(svcs);
      setStaffList(stf);
    } catch (err) {
      console.error(err);
    }
  }, [writableBranchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (bookingMeta) {
      if (bookingMeta.customerName || bookingMeta.customerPhone) {
        setShowCustomerFields(true);
        setCustomerName(bookingMeta.customerName || '');
        setCustomerPhone(bookingMeta.customerPhone || '');
      }
      if (bookingMeta.staffName) {
        setSelectedStaffName(bookingMeta.staffName);
      }
      if (Number(bookingMeta.advancePaid) > 0) {
        setDiscountType('fixed');
        setDiscountValue(String(bookingMeta.advancePaid));
      }
      setMobileView('billing');
    }
  }, [bookingMeta]);

  const filteredServices = services.filter((s) => {
    const matchCat = category === 'All' || s.category === category;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      (s.description || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const rawDisc = Math.max(0, Number(discountValue || 0));
  const discountAmount =
    discountType === 'percent'
      ? Math.min(subtotal, Math.round((subtotal * rawDisc) / 100))
      : Math.min(subtotal, rawDisc);
  const afterDisc = Math.max(0, subtotal - discountAmount);
  const gstAmount = Math.round((afterDisc * Math.max(0, Number(gstRate || 0))) / 100);
  const grossAfterTax = afterDisc + gstAmount;
  const voucherDeduction = appliedVoucher
    ? Math.min(grossAfterTax, Number(appliedVoucher.remainingBalance || 0))
    : 0;
  const finalTotal = Math.max(0, grossAfterTax - voucherDeduction);

  const handleApplyVoucher = async () => {
    const code = voucherCodeInput.trim().toUpperCase();
    if (!code) return;
    setVoucherMsg('');
    try {
      const v = await apiRequest(`/vouchers/lookup/${encodeURIComponent(code)}`);
      setAppliedVoucher(v);
      setVoucherMsg(`Applied ${v.title} (Bal: ${formatINR(v.remainingBalance)})`);
    } catch (err) {
      setAppliedVoucher(null);
      setVoucherMsg(err.message);
    }
  };

  const openAddService = () => {
    const cat = category === 'All' ? 'Makeup Services' : category;
    setSvcForm({
      name: '',
      category: cat,
      itemType: cat === 'Studio Products' ? 'product' : 'service',
      price: '',
      durationMins: '45',
      description: '',
      image: defaultImgForCat(cat),
    });
    setServiceModal({ mode: 'add' });
  };

  const openEditService = (svc, e) => {
    e.stopPropagation();
    setSvcForm({
      name: svc.name,
      category: svc.category,
      itemType: svc.itemType || 'service',
      price: String(svc.price),
      durationMins: String(svc.durationMins || 30),
      description: svc.description || '',
      image: svc.image || defaultImgForCat(svc.category),
    });
    setServiceModal({ mode: 'edit', id: svc.id });
  };

  const handlePhotoUpload = (e) => {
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
        setSvcForm((prev) => ({ ...prev, image: res.url }));
      } catch (err) {
        alert(err.message || 'Upload failed');
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    try {
      if (serviceModal.mode === 'add') {
        await apiRequest('/services', {
          method: 'POST',
          body: JSON.stringify({ ...svcForm, branchId: writableBranchId }),
        });
      } else {
        await apiRequest(`/services/${serviceModal.id}`, {
          method: 'PUT',
          body: JSON.stringify(svcForm),
        });
      }
      setServiceModal(null);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteService = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this service/product from catalogue?')) return;
    try {
      await apiRequest(`/services/${id}`, { method: 'DELETE' });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleGenerateReceipt = async () => {
    if (items.length === 0) {
      setBillError('Please select at least one service or product.');
      return;
    }
    setBillError('');
    setSubmittingBill(true);
    try {
      const payload = {
        branchId: writableBranchId,
        items,
        customerName: showCustomerFields ? customerName.trim() : '',
        customerPhone: showCustomerFields ? customerPhone.trim() : '',
        customerBirthday: showCustomerFields ? customerBirthday : '',
        customerAnniversary: showCustomerFields ? customerAnniversary : '',
        discountType,
        discountValue: Number(discountValue || 0),
        gstRate: Number(gstRate || 0),
        paymentMethod,
        paidAmount: isPartialPayment ? Number(paidAmountInput || 0) : finalTotal,
        staffName: selectedStaffName,
        appointmentId: bookingMeta?.appointmentId || null,
        voucherCode: appliedVoucher?.code || '',
        notes: bookingMeta?.bookingCode ? `From Booking ${bookingMeta.bookingCode}` : '',
      };
      const res = await apiRequest('/bills', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReceiptData(res);
      clearCart();
      setCustomerName('');
      setCustomerPhone('');
      setCustomerBirthday('');
      setCustomerAnniversary('');
      setShowCustomerFields(false);
      setDiscountValue('');
      setIsPartialPayment(false);
      setPaidAmountInput('');
      setVoucherCodeInput('');
      setAppliedVoucher(null);
      setVoucherMsg('');
    } catch (err) {
      setBillError(err.message || 'Could not generate bill');
    } finally {
      setSubmittingBill(false);
    }
  };

  return (
    <div className="space-y-4">
      {activeBranchObj?.isActive === false && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-rose-200 uppercase tracking-wider">
              {activeBranchObj.shortName} Branch Is Currently Shut Down
            </p>
            <p className="text-ivory/70">New billing is paused for this branch until reopened.</p>
          </div>
          {user?.role === 'superadmin' && (
            <button
              onClick={() => toggleBranchStatus(activeBranchObj.id, true)}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-obsidian font-bold"
            >
              Reopen {activeBranchObj.shortName} Branch
            </button>
          )}
        </div>
      )}

      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold gold-gradient-text">
            Ladies Services, Photos &amp; Smart Billing
          </h1>
          <p className="text-xs text-ivory/65">
            Branch: <span className="text-champagne-200 font-semibold">{activeBranchObj?.shortName || writableBranchId}</span> · Tap any service photo to add to billing · Customer details are optional
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role === 'superadmin' && activeBranchId === 'all' && (
            <select
              value={writableBranchId}
              onChange={(e) => switchBranch(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#14141a] border border-champagne-500/35 text-xs font-semibold text-champagne-200"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Billing at: {b.shortName}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={openAddService}
            className="gold-btn px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition"
          >
            <Camera className="w-4 h-4" /> Add Service &amp; Photo
          </button>
        </div>
      </div>

      {/* Mobile View Tabs */}
      <div className="lg:hidden grid grid-cols-2 gap-2">
        <button
          onClick={() => setMobileView('services')}
          className={`py-2.5 rounded-xl text-xs font-bold border transition ${
            mobileView === 'services'
              ? 'bg-champagne-400 text-obsidian border-champagne-300'
              : 'bg-[#14141a] text-ivory/75 border-champagne-500/20'
          }`}
        >
          1. Services ({filteredServices.length})
        </button>
        <button
          onClick={() => setMobileView('billing')}
          className={`py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
            mobileView === 'billing'
              ? 'bg-champagne-400 text-obsidian border-champagne-300'
              : 'bg-[#14141a] text-ivory/75 border-champagne-500/20'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" /> 2. Billing ({totalItemsCount}) · {formatINR(finalTotal)}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: PHOTO-RICH LADIES SERVICE & PRODUCT CATALOGUE */}
        <div
          className={`lg:col-span-7 xl:col-span-8 space-y-4 ${
            mobileView === 'billing' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="glass-panel rounded-2xl p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-champagne-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bridal makeup, hair spa, 24K gold facial, gel nails, serum..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#14141a] border border-champagne-500/25 text-sm text-ivory focus:outline-none focus:border-champagne-400"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    category === cat
                      ? 'gold-btn'
                      : 'bg-[#14141a] text-ivory/70 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* 3D Photo Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredServices.map((svc) => {
              const inCart = items.find((i) => i.serviceId === svc.id);
              const photoSrc = svc.image || defaultImgForCat(svc.category);
              return (
                <Tilt3DCard
                  key={svc.id}
                  onClick={() => addItem(svc)}
                  className={`overflow-hidden cursor-pointer flex flex-col justify-between relative ${
                    inCart ? 'ring-2 ring-champagne-400' : ''
                  }`}
                >
                  {/* Service Photo Header */}
                  <div className="relative h-36 w-full overflow-hidden bg-[#14141a]">
                    <img
                      src={photoSrc}
                      alt={svc.name}
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0f] via-black/15 to-black/35" />

                    <span className="absolute top-2.5 left-2.5 text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/75 text-champagne-200 border border-champagne-400/40">
                      {svc.category}
                    </span>

                    <div
                      className="absolute top-2 right-2 flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={(e) => openEditService(svc, e)}
                        className="p-1.5 rounded-lg bg-black/70 hover:bg-champagne-500 hover:text-obsidian text-champagne-200 border border-champagne-400/30 transition"
                        title="Edit / Change Photo"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteService(svc.id, e)}
                        className="p-1.5 rounded-lg bg-black/70 hover:bg-rose-500 text-rose-200 border border-rose-400/30 transition"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Service Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-semibold text-sm text-ivory leading-snug">
                        {svc.name}
                      </h3>
                      {svc.description && (
                        <p className="mt-1 text-[11px] text-ivory/55 line-clamp-2">{svc.description}</p>
                      )}
                    </div>

                    <div className="mt-3.5 pt-2.5 border-t border-champagne-500/15 flex items-center justify-between">
                      <div>
                        <span className="font-display text-xl font-bold text-champagne-300">
                          {formatINR(svc.price)}
                        </span>
                        {svc.durationMins > 0 && (
                          <span className="ml-2 text-[10px] text-ivory/50">{svc.durationMins}m</span>
                        )}
                      </div>
                      {inCart ? (
                        <span className="px-2.5 py-1 rounded-xl bg-champagne-400 text-obsidian text-xs font-bold">
                          Added ×{inCart.quantity}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-xl bg-champagne-500/15 text-champagne-200 border border-champagne-400/35 text-xs font-semibold flex items-center gap-1">
                          <Plus className="w-3.5 h-3.5" /> Add
                        </span>
                      )}
                    </div>
                  </div>
                </Tilt3DCard>
              );
            })}
          </div>
        </div>

        {/* RIGHT: FAST SMART BILLING CART */}
        <div
          className={`lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 space-y-4 ${
            mobileView === 'services' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-champagne-500/20">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-champagne-400" />
                <h2 className="font-display text-xl font-bold text-ivory">Billing Cart</h2>
              </div>
              {items.length > 0 && (
                <button onClick={clearCart} className="text-xs text-rose-300 hover:underline">
                  Clear All
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="py-8 text-center text-ivory/50 text-xs border border-dashed border-champagne-500/25 rounded-2xl">
                <Sparkles className="w-6 h-6 mx-auto mb-2 text-champagne-400/70" />
                Tap any ladies beauty service photo to add it to billing.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {items.map((item) => (
                  <div
                    key={item.serviceId}
                    className="p-2.5 rounded-xl bg-[#14141a] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-ivory truncate">{item.name}</p>
                      <p className="text-[11px] text-champagne-300">{formatINR(item.price)} each</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => updateQty(item.serviceId, -1)}
                        className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center hover:bg-white/20"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold w-5 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateQty(item.serviceId, 1)}
                        className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center hover:bg-white/20"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => removeItem(item.serviceId)}
                        className="p-1 text-rose-300/75 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* OPTIONAL CUSTOMER DETAILS */}
            <div className="p-3 rounded-2xl bg-[#14141a] border border-champagne-500/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ivory flex items-center gap-1.5">
                    {showCustomerFields ? (
                      <UserPlus className="w-3.5 h-3.5 text-champagne-300" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
                    )}
                    Customer Details <span className="text-[10px] text-champagne-300">(Optional)</span>
                  </p>
                  {!showCustomerFields && (
                    <p className="text-[11px] text-ivory/55">Walk-in Customer · No details required</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomerFields((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-champagne-500/15 border border-champagne-400/35 text-[11px] font-semibold text-champagne-200 hover:bg-champagne-500/25 transition"
                >
                  {showCustomerFields ? 'Skip Details' : 'Add Details'}
                </button>
              </div>

              {showCustomerFields && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Guest Name (optional)"
                      className="px-3 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory focus:outline-none focus:border-champagne-400"
                    />
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Mobile (optional)"
                      className="px-3 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory focus:outline-none focus:border-champagne-400"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-ivory/55 mb-0.5">Date of Birth (optional)</label>
                      <input
                        type="date"
                        value={customerBirthday}
                        onChange={(e) => setCustomerBirthday(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory focus:outline-none focus:border-champagne-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-ivory/55 mb-0.5">Anniversary (optional)</label>
                      <input
                        type="date"
                        value={customerAnniversary}
                        onChange={(e) => setCustomerAnniversary(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory focus:outline-none focus:border-champagne-400"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-ivory/60 mb-1">
                  Discount
                </label>
                <div className="flex rounded-xl overflow-hidden border border-white/15 bg-[#0b0b0f]">
                  <input
                    type="number"
                    min="0"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder="0"
                    className="w-full px-2.5 py-2 text-xs bg-transparent text-ivory focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setDiscountType((t) => (t === 'fixed' ? 'percent' : 'fixed'))}
                    className="px-2.5 bg-white/10 text-champagne-200 text-xs font-bold flex items-center"
                  >
                    {discountType === 'fixed' ? <IndianRupee className="w-3 h-3" /> : <Percent className="w-3 h-3" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider text-ivory/60 mb-1">
                  GST %
                </label>
                <select
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory focus:outline-none"
                >
                  <option value="0">0% (No GST)</option>
                  <option value="5">5% GST</option>
                  <option value="18">18% GST</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-ivory/60 mb-1">
                Attending Stylist / Artist (Optional)
              </label>
              <select
                value={selectedStaffName}
                onChange={(e) => setSelectedStaffName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory focus:outline-none"
              >
                <option value="">Any Studio Artist</option>
                {staffList.map((st) => (
                  <option key={st.id} value={st.name}>
                    {st.name} ({st.designation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-ivory/60 mb-1.5">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['UPI', 'Cash', 'Card'].map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      paymentMethod === pm
                        ? 'bg-champagne-500/25 border-champagne-400 text-champagne-100'
                        : 'bg-white/5 border-white/10 text-ivory/65'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>

              <label className="mt-2.5 flex items-center gap-2 text-xs text-ivory/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPartialPayment}
                  onChange={(e) => setIsPartialPayment(e.target.checked)}
                  className="rounded accent-champagne-500"
                />
                Partial / Pending Payment
              </label>

              {isPartialPayment && (
                <input
                  type="number"
                  min="0"
                  max={finalTotal}
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  placeholder={`Paid now (out of ${formatINR(finalTotal)})`}
                  className="mt-2 w-full px-3 py-2 rounded-xl bg-[#0b0b0f] border border-amber-400/40 text-xs text-ivory focus:outline-none"
                />
              )}
            </div>

            {/* VIP Glow Pass / Gift Voucher Redemption */}
            <div className="p-3 rounded-2xl bg-[#14141a] border border-champagne-500/20 space-y-1.5">
              <label className="block text-[10px] uppercase tracking-wider text-champagne-300">
                VIP Glow Pass / Gift Voucher (Optional)
              </label>
              <div className="flex gap-1.5">
                <input
                  value={voucherCodeInput}
                  onChange={(e) => setVoucherCodeInput(e.target.value)}
                  placeholder="e.g. GG-NID-101"
                  className="flex-1 px-2.5 py-2 rounded-xl bg-[#0b0b0f] border border-white/15 text-xs text-ivory uppercase"
                />
                {appliedVoucher ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedVoucher(null);
                      setVoucherCodeInput('');
                      setVoucherMsg('');
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/20 text-rose-200 text-xs font-semibold"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleApplyVoucher}
                    className="px-3 py-2 rounded-xl bg-champagne-500/20 border border-champagne-400/40 text-champagne-200 text-xs font-bold"
                  >
                    Apply
                  </button>
                )}
              </div>
              {voucherMsg && (
                <p className={`text-[11px] ${appliedVoucher ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {voucherMsg}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-champagne-500/20 space-y-1.5 text-xs">
              <div className="flex justify-between text-ivory/70">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-rose-300">
                  <span>Discount</span>
                  <span>- {formatINR(discountAmount)}</span>
                </div>
              )}
              {gstAmount > 0 && (
                <div className="flex justify-between text-ivory/70">
                  <span>GST ({gstRate}%)</span>
                  <span>{formatINR(gstAmount)}</span>
                </div>
              )}
              {voucherDeduction > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <span>Glow Pass ({appliedVoucher.code})</span>
                  <span>- {formatINR(voucherDeduction)}</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-1 text-base font-bold text-champagne-200">
                <span>Final Total</span>
                <span className="font-display text-2xl">{formatINR(finalTotal)}</span>
              </div>
            </div>

            {billError && (
              <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
                {billError}
              </p>
            )}

            <button
              onClick={handleGenerateReceipt}
              disabled={submittingBill || items.length === 0 || activeBranchObj?.isActive === false}
              className="w-full gold-btn py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Receipt className="w-4 h-4" />
              {activeBranchObj?.isActive === false
                ? 'Branch Shut Down (Closed)'
                : submittingBill
                ? 'Saving & Creating Receipt...'
                : 'Generate Receipt'}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Checkout Shortcut */}
      {mobileView === 'services' && items.length > 0 && (
        <div className="lg:hidden fixed bottom-16 left-3 right-3 z-20">
          <button
            onClick={() => setMobileView('billing')}
            className="w-full gold-btn py-3 px-4 rounded-2xl flex items-center justify-between text-sm shadow-2xl"
          >
            <span>{totalItemsCount} Service(s) Selected</span>
            <span className="font-bold">Go to Billing · {formatINR(finalTotal)} →</span>
          </button>
        </div>
      )}

      {/* 3D Receipt Modal */}
      {receiptData && (
        <ReceiptModal3D
          bill={receiptData.bill}
          branch={receiptData.branch || activeBranchObj}
          onClose={() => setReceiptData(null)}
        />
      )}

      {/* Add / Edit Service & Photo Modal */}
      <AnimatePresence>
        {serviceModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="w-full max-w-md glass-panel rounded-3xl p-5 space-y-4 max-h-[92dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-bold gold-gradient-text">
                  {serviceModal.mode === 'add' ? 'Add Service & Photo' : 'Edit Service & Photo'}
                </h3>
                <button onClick={() => setServiceModal(null)} className="p-1.5 rounded-lg bg-white/5">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveService} className="space-y-3 text-xs">
                {/* Live Photo Preview + Upload */}
                <div className="space-y-2">
                  <div className="relative h-40 w-full rounded-2xl overflow-hidden border border-champagne-400/40 bg-[#14141a]">
                    <img
                      src={svcForm.image || defaultImgForCat(svcForm.category)}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                    <label className="absolute bottom-2.5 right-2.5 gold-btn px-3 py-1.5 rounded-xl text-[11px] cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {PRESET_PHOTOS.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => setSvcForm({ ...svcForm, image: p.url })}
                        className={`px-2 py-1 rounded-lg border text-[10px] whitespace-nowrap ${
                          svcForm.image === p.url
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
                    value={svcForm.name}
                    onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                    placeholder="e.g. Royal Bridal Makeup"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-ivory/75 mb-1">Category</label>
                    <select
                      value={svcForm.category}
                      onChange={(e) =>
                        setSvcForm({
                          ...svcForm,
                          category: e.target.value,
                          itemType: e.target.value === 'Studio Products' ? 'product' : 'service',
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    >
                      {CATEGORIES.filter((c) => c !== 'All').map((c) => (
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
                      value={svcForm.price}
                      onChange={(e) => setSvcForm({ ...svcForm, price: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-ivory/75 mb-1">Description</label>
                  <textarea
                    rows="2"
                    value={svcForm.description}
                    onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#14141a] border border-white/15 text-ivory"
                  />
                </div>
                <button type="submit" className="w-full gold-btn py-3 rounded-xl text-sm">
                  Save to {activeBranchObj?.shortName || writableBranchId} Catalogue
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
