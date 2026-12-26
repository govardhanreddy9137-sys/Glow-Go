import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Printer,
  Download,
  MessageCircle,
  X,
  CheckCircle2,
  Copy,
  Check,
  FileText,
  Receipt,
  Image as ImageIcon,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../../lib/api';
import {
  RECEIPT_FORMATS,
  buildWhatsAppMessage,
  copyReceiptPhotoToClipboard,
  downloadReceiptPdf,
  downloadReceiptPhoto,
  generateReceiptQrDataUrl,
  getReceiptImageFile,
  getReceiptPdfFile,
  printReceiptOnePage,
} from '../../lib/pdfReceipt';

export default function ReceiptModal3D({ bill: initialBill, branch, onClose, onUpdated }) {
  const [bill, setBill] = useState(initialBill);
  const [format, setFormat] = useState('a4'); // 'thermal' | 'a4'
  const [askPhone, setAskPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState(initialBill?.customerPhone || '');
  const [shareNote, setShareNote] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPhoto, setCopiedPhoto] = useState(false);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [filesReady, setFilesReady] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const receiptCaptureRef = useRef(null);
  const cachedFilesRef = useRef({ photoFile: null, pdfFile: null });

  const shareUrl = `${window.location.origin}/receipt/${initialBill?.billNo || ''}?t=${initialBill?.shareToken || ''}`;

  useEffect(() => {
    if (!initialBill?.billNo) return;
    generateReceiptQrDataUrl(shareUrl).then((url) => {
      if (url) setQrDataUrl(url);
    });
  }, [initialBill?.billNo, shareUrl]);

  // Pre-generate Photo (PNG) + PDF in background so navigator.share() fires synchronously inside tap gesture on mobile
  useEffect(() => {
    if (!initialBill?.billNo) return;
    let cancelled = false;
    setFilesReady(false);
    const timer = setTimeout(async () => {
      try {
        const [photoFile, pdfFile] = await Promise.all([
          getReceiptImageFile(receiptCaptureRef.current, initialBill.billNo),
          getReceiptPdfFile(initialBill, branch),
        ]);
        if (!cancelled) {
          cachedFilesRef.current = { photoFile, pdfFile };
          setFilesReady(Boolean(photoFile || pdfFile));
        }
      } catch {
        if (!cancelled) setFilesReady(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [initialBill, branch, format, qrDataUrl]);

  if (!bill) return null;

  const logShareAttempt = async (phone, method) => {
    try {
      const updated = await apiRequest(`/bills/${bill.id}/share`, {
        method: 'POST',
        body: JSON.stringify({ phone, method }),
      });
      setBill(updated);
      if (onUpdated) onUpdated(updated);
    } catch {
      // Non-blocking audit log
    }
  };

  const handleWhatsAppTrigger = () => {
    const cleanPhone = (phoneInput || bill.customerPhone || '').replace(/\D/g, '');
    if (!cleanPhone) {
      setAskPhone(true);
      return;
    }
    executeWhatsAppShare(cleanPhone);
  };

  const shareSingleFile = async (kind) => {
    const file = kind === 'photo' ? cachedFilesRef.current.photoFile : cachedFilesRef.current.pdfFile;
    const message = buildWhatsAppMessage(bill, branch, shareUrl);
    if (file && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Glow & Go Receipt ${bill.billNo}`,
          text: message,
          files: [file],
        });
        await logShareAttempt(bill.customerPhone || phoneInput || '', `native_${kind}_share`);
        setShareNote(`Receipt ${kind === 'photo' ? 'Photo (PNG)' : 'PDF'} shared!`);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    if (kind === 'photo') {
      await downloadReceiptPhoto(receiptCaptureRef.current, bill.billNo);
      setShareNote('Receipt Photo (PNG) downloaded — attach it in WhatsApp!');
    } else {
      await downloadReceiptPdf(bill, branch, format);
      setShareNote('Receipt PDF downloaded — attach it in WhatsApp!');
    }
  };

  const executeWhatsAppShare = async (rawPhone) => {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setShareNote('Please enter a valid 10-digit WhatsApp mobile number.');
      return;
    }
    setSharingBusy(true);
    const intlPhone = digits.length === 10 ? `91${digits}` : digits;
    const message = buildWhatsAppMessage(bill, branch, shareUrl);
    const waUrl = `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;

    // 1. Mobile/Tablet Native Share Sheet: MUST run synchronously with pre-cached files so browser keeps tap gesture!
    const { photoFile, pdfFile } = cachedFilesRef.current;
    // Order: message matter (with map review link) + PDF first, then Photo
    const cachedList = [pdfFile, photoFile].filter(Boolean);
    const canUseNativeShare =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function';

    if (canUseNativeShare && cachedList.length > 0 && navigator.canShare({ files: cachedList })) {
      try {
        await navigator.share({
          title: `Glow & Go Receipt ${bill.billNo}`,
          text: message,
          files: cachedList,
        });
        await logShareAttempt(digits, 'native_photo_and_pdf_share');
        setAskPhone(false);
        setShareNote('Receipt Photo + PDF shared directly!');
        setSharingBusy(false);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') {
          setSharingBusy(false);
          return;
        }
        // Some older mobile browsers reject 2 mixed files in one share — fall back to photo-only or download
      }
    }

    // 2. Desktop / fallback: open exact contact's WhatsApp chat IMMEDIATELY inside click gesture (no await before open!)
    window.open(waUrl, '_blank', 'noopener,noreferrer');

    // Simultaneously prepare/download PDF first, then Photo (PNG), and copy Photo to clipboard (Ctrl+V)
    await downloadReceiptPdf(bill, branch, format);
    const [copied] = await Promise.all([
      copyReceiptPhotoToClipboard(receiptCaptureRef.current),
      downloadReceiptPhoto(receiptCaptureRef.current, bill.billNo),
    ]);

    // Also try Official WhatsApp Business Cloud API in background if configured on server
    apiRequest(`/bills/${bill.id}/send-whatsapp-api`, {
      method: 'POST',
      body: JSON.stringify({ phone: digits, message }),
    }).catch(() => {});

    await logShareAttempt(digits, 'whatsapp_photo_and_pdf');
    setAskPhone(false);
    setShareNote(
      copied
        ? `Opened WhatsApp chat for +${intlPhone}! Photo & PDF downloaded in parallel and Photo copied — press Ctrl+V in chat to send photo & attach PDF.`
        : `Opened WhatsApp chat for +${intlPhone}! Receipt Photo (PNG) & PDF downloaded in parallel — tap "Photo Only" or "PDF Only" below to share each directly on mobile.`
    );
    setSharingBusy(false);
  };

  const handleCopyPhoto = async () => {
    const ok = await copyReceiptPhotoToClipboard(receiptCaptureRef.current);
    if (ok) {
      setCopiedPhoto(true);
      setTimeout(() => setCopiedPhoto(false), 2500);
    } else {
      await downloadReceiptPhoto(receiptCaptureRef.current, bill.billNo);
      setShareNote('Receipt Photo (PNG) downloaded!');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setShareNote(shareUrl);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.88, rotateX: 16, y: 30 }}
          animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          style={{ perspective: 1200 }}
          className="relative w-full max-w-4xl glass-panel rounded-3xl p-4 sm:p-6 max-h-[94dvh] overflow-y-auto"
        >
          {/* Modal Top Header */}
          <div className="no-print flex items-center justify-between gap-3 pb-4 border-b border-champagne-500/20">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold gold-gradient-text">
                  Receipt Ready · {bill.billNo}
                </h2>
                <p className="text-xs text-ivory/65">
                  Saved to {branch?.shortName || bill.branchId} revenue · Print/Download or Share Photo + PDF on WhatsApp
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-ivory/80 transition"
              aria-label="Close receipt"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: GOLD-FOIL SALON RECEIPT (Captured as Photo + Printed) */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="no-print flex flex-wrap items-center justify-center gap-2 mb-3 bg-[#101014] p-1 rounded-xl border border-champagne-500/25">
                {[
                  { key: 'a4', label: 'A4 Invoice', icon: FileText },
                  { key: 'thermal80', label: '80mm Thermal', icon: Receipt },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.key}
                      onClick={() => setFormat(opt.key)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        format === opt.key
                          ? 'bg-champagne-400 text-obsidian'
                          : 'text-ivory/70 hover:text-ivory'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {opt.label}
                    </button>
                  );
                })}
              </div>

              <motion.div
                ref={receiptCaptureRef}
                layout
                className={`print-only-container relative bg-[#fcfaf5] text-[#141216] rounded-2xl shadow-[0_25px_65px_-15px_rgba(230,179,75,0.38)] border-[3px] border-champagne-400 overflow-hidden transition-all ${
                  RECEIPT_FORMATS[format]?.previewMaxW || 'w-full'
                }`}
              >
                <div className="relative bg-gradient-to-br from-[#070709] via-[#131118] to-[#08070a] text-ivory px-5 py-6 border-b-[4px] border-champagne-400 overflow-hidden">
                  <div className="relative flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="p-0.5 rounded-full bg-gradient-to-tr from-champagne-600 via-champagne-200 to-champagne-500 shadow-gold shrink-0">
                        <img
                          src="/glow-and-go-logo.jpg"
                          alt="Glow & Go Beauty Studio"
                          crossOrigin="anonymous"
                          className="w-16 h-16 rounded-full object-cover border-2 border-[#070709]"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-xl sm:text-2xl font-bold text-champagne-300 leading-none tracking-wide">
                          GLOW &amp; GO
                        </h3>
                        <p className="text-[9px] uppercase tracking-[0.24em] text-champagne-200/90 mt-1">
                          Ladies Beauty Studio
                        </p>
                        <p className="text-[8px] uppercase tracking-[0.18em] text-ivory/65 mt-0.5">
                          Skin · Hair · Makeup · Nails
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="inline-block px-2.5 py-0.5 rounded-full border border-champagne-400/50 bg-champagne-500/10 text-[9px] uppercase tracking-[0.2em] text-champagne-200 mb-1">
                        Official Bill
                      </span>
                      <p className="font-display text-xl sm:text-2xl font-bold tracking-wider text-champagne-200">
                        INVOICE / RECEIPT
                      </p>
                      <p className="text-[11px] italic font-display text-champagne-100/80">
                        Thank you for choosing us!
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-6 text-xs space-y-4">
                  <div className="flex flex-wrap justify-between gap-3 bg-[#f5efe2]/80 border border-champagne-400/35 rounded-xl p-3.5">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                        Studio Branch
                      </p>
                      <p className="font-bold text-neutral-900 text-sm">
                        {branch?.shortName || bill.branchId} Branch
                      </p>
                      {branch?.address && (
                        <p className="text-[11px] text-neutral-600 max-w-[235px] leading-snug">
                          {branch.address}
                        </p>
                      )}
                      {!bill.isWalkIn && (bill.customerName || bill.customerPhone) && (
                        <div className="mt-2 pt-1.5 border-t border-dashed border-amber-400/60 text-[11px]">
                          {bill.customerName && bill.customerName !== 'Walk-in Customer' && (
                            <p className="font-semibold text-neutral-900">Guest: {bill.customerName}</p>
                          )}
                          {bill.customerPhone && (
                            <p className="text-neutral-700">Mobile: {bill.customerPhone}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="text-right space-y-1">
                      <div>
                        <span className="text-[10px] uppercase text-neutral-500 mr-2">Invoice #</span>
                        <span className="font-bold text-neutral-950">{bill.billNo}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-neutral-500 mr-2">Date</span>
                        <span className="font-medium text-neutral-800">{formatDateTime(bill.createdAt)}</span>
                      </div>
                      {bill.staffName && (
                        <div>
                          <span className="text-[10px] uppercase text-neutral-500 mr-2">Stylist</span>
                          <span className="font-medium text-neutral-800">{bill.staffName}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#0e0e12] text-champagne-200 text-[10px] uppercase tracking-wider">
                        <th className="py-2.5 px-3 rounded-tl-lg">Description</th>
                        <th className="py-2.5 px-2 text-center">Qty</th>
                        <th className="py-2.5 px-2 text-right">Price</th>
                        <th className="py-2.5 px-3 text-right rounded-tr-lg">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-200/60">
                      {(bill.items || []).map((item, idx) => (
                        <tr key={idx} className={idx % 2 === 1 ? 'bg-amber-50/40' : ''}>
                          <td className="py-2.5 px-3 font-semibold text-neutral-900">{item.name}</td>
                          <td className="py-2.5 px-2 text-center text-neutral-700">{item.quantity}</td>
                          <td className="py-2.5 px-2 text-right text-neutral-700">{formatINR(item.price)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-neutral-950">
                            {formatINR(item.lineTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 items-end">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-full bg-[#0e0e12] border-2 border-champagne-400 flex flex-col items-center justify-center text-center shadow-md shrink-0">
                        <span className="text-[7px] uppercase tracking-widest text-champagne-300">Studio</span>
                        <span className="font-display italic text-xs font-bold text-champagne-200 leading-tight">
                          {bill.paymentStatus}
                        </span>
                        <span className="text-[7px] uppercase tracking-widest text-champagne-300">Verified</span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                          Payment Method
                        </p>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#f3ead7] border border-champagne-400/50 font-bold text-neutral-900">
                          <span>{bill.paymentMethod}</span>
                        </div>
                        <p className="font-display italic text-base text-amber-900">
                          Thank you!
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-neutral-700 px-2">
                        <span>SUBTOTAL</span>
                        <span className="font-semibold">{formatINR(bill.subtotal)}</span>
                      </div>
                      {Number(bill.discountAmount) > 0 && (
                        <div className="flex justify-between text-rose-700 px-2">
                          <span>DISCOUNT</span>
                          <span className="font-semibold">- {formatINR(bill.discountAmount)}</span>
                        </div>
                      )}
                      {Number(bill.gstAmount) > 0 && (
                        <div className="flex justify-between text-neutral-700 px-2">
                          <span>GST ({bill.gstRate}%)</span>
                          <span className="font-semibold">{formatINR(bill.gstAmount)}</span>
                        </div>
                      )}
                      {Number(bill.voucherRedeemedAmount) > 0 && (
                        <div className="flex justify-between text-emerald-700 px-2 font-semibold">
                          <span>GLOW PASS ({bill.voucherCode})</span>
                          <span>- {formatINR(bill.voucherRedeemedAmount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center bg-gradient-to-r from-[#0e0e12] to-[#1d1a22] border border-champagne-400/60 text-champagne-200 px-3.5 py-2.5 rounded-xl font-bold text-sm shadow-md">
                        <span>TOTAL</span>
                        <span className="text-base text-champagne-300">{formatINR(bill.totalAmount)}</span>
                      </div>
                      {Number(bill.pendingAmount) > 0 && (
                        <div className="flex justify-between text-[11px] font-bold text-rose-700 px-2">
                          <span>Paid: {formatINR(bill.paidAmount)}</span>
                          <span>Due: {formatINR(bill.pendingAmount)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-[#070709] via-[#121016] to-[#070709] text-champagne-200/90 px-5 py-3.5 border-t-[3px] border-champagne-400 text-[11px] flex items-center justify-between gap-3">
                  <div className="text-left">
                    <p className="font-display italic text-base text-champagne-200 leading-tight">
                      We appreciate your trust and support!
                    </p>
                    <p className="text-[10px] text-ivory/65 mt-0.5">
                      {branch?.phone || ''} · Glow &amp; Go Beauty Studio · Skin | Hair | Makeup | Nails
                    </p>
                  </div>
                  {qrDataUrl && (
                    <div className="flex flex-col items-center shrink-0">
                      <img
                        src={qrDataUrl}
                        alt="Digital Receipt QR"
                        className="w-14 h-14 rounded-lg border border-champagne-400/70 bg-[#fcfaf5] p-0.5"
                      />
                      <span className="text-[7px] uppercase tracking-wider text-champagne-200/80 mt-0.5">
                        Scan Receipt
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>

            {/* RIGHT: TWO LARGE PROMINENT OPTIONS (WITH PHOTO + PDF) */}
            <div className="no-print lg:col-span-5 space-y-4">
              {/* OPTION 1: Print / Download PDF / Download Photo */}
              <div className="glass-card-3d p-5 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-champagne-300 bg-champagne-500/15 px-2.5 py-1 rounded-full border border-champagne-400/40">
                    Option 1
                  </span>
                  <Printer className="w-5 h-5 text-champagne-400" />
                </div>
                <h4 className="font-display text-xl font-bold text-ivory">Print / Download Receipt</h4>
                <p className="text-xs text-ivory/65">
                  Print thermal/A4 receipt, download PDF invoice, or save as a high-res Receipt Photo (PNG).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    onClick={() => printReceiptOnePage(receiptCaptureRef.current, format)}
                    className="gold-btn py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  <button
                    onClick={() => downloadReceiptPdf(bill, branch, format)}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-champagne-400/45 text-champagne-100 font-semibold flex items-center justify-center gap-1.5 text-xs transition"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button
                    onClick={() => downloadReceiptPhoto(receiptCaptureRef.current, bill.billNo)}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-champagne-400/45 text-champagne-100 font-semibold flex items-center justify-center gap-1.5 text-xs transition"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> Photo
                  </button>
                </div>
              </div>

              {/* OPTION 2: Share Photo + PDF on WhatsApp */}
              <div className="glass-card-3d p-5 rounded-2xl space-y-3 border-emerald-400/35">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-400/35">
                    Option 2
                  </span>
                  <MessageCircle className="w-5 h-5 text-emerald-400" />
                </div>
                <h4 className="font-display text-xl font-bold text-ivory">Share Photo &amp; PDF on WhatsApp</h4>
                <p className="text-xs text-ivory/65">
                  Sends Receipt Photo (PNG) + PDF invoice + link via mobile share or WhatsApp Web.
                </p>

                {!askPhone ? (
                  <button
                    onClick={handleWhatsAppTrigger}
                    disabled={sharingBusy}
                    className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:brightness-110 text-white font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 transition disabled:opacity-60"
                  >
                    <MessageCircle className="w-5 h-5" />
                    {sharingBusy
                      ? 'Preparing Photo & PDF...'
                      : bill.customerPhone
                      ? `Share Photo + PDF (${bill.customerPhone})`
                      : 'Share Photo + PDF on WhatsApp'}
                  </button>
                ) : (
                  <div className="space-y-2.5 bg-[#0b0b0f] p-3.5 rounded-xl border border-emerald-400/40">
                    <label className="block text-xs font-semibold text-emerald-200">
                      Enter Guest Mobile Number (only needed for WhatsApp):
                    </label>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="e.g. 9848012345"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#14141a] border border-emerald-400/40 text-ivory text-sm focus:outline-none focus:border-emerald-300"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => executeWhatsAppShare(phoneInput)}
                        disabled={sharingBusy}
                        className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-obsidian font-bold text-xs transition"
                      >
                        {sharingBusy ? 'Preparing...' : 'Send Photo + PDF'}
                      </button>
                      <button
                        onClick={() => setAskPhone(false)}
                        className="px-3 py-2.5 rounded-xl bg-white/10 text-ivory/75 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => shareSingleFile('pdf')}
                    className="py-2 px-3 rounded-xl bg-champagne-500/10 hover:bg-champagne-500/20 border border-champagne-400/35 text-xs text-champagne-200 flex items-center justify-center gap-1.5 transition"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Share PDF Only
                  </button>
                  <button
                    onClick={() => shareSingleFile('photo')}
                    className="py-2 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/35 text-xs text-emerald-200 flex items-center justify-center gap-1.5 transition"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Share Photo Only
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleCopyPhoto}
                    className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-champagne-200 flex items-center justify-center gap-1.5 transition"
                  >
                    {copiedPhoto ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <ImageIcon className="w-3.5 h-3.5" />}
                    {copiedPhoto ? 'Photo Copied!' : 'Copy Photo'}
                  </button>
                  <button
                    onClick={handleCopyLink}
                    className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-ivory/80 flex items-center justify-center gap-1.5 transition"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Link Copied!' : 'Copy Link'}
                  </button>
                </div>

                {!filesReady && (
                  <p className="text-[10px] text-champagne-200/75 text-center">
                    Preparing Receipt Photo &amp; PDF for instant sharing...
                  </p>
                )}

                {shareNote && (
                  <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/20 rounded-lg px-3 py-2">
                    {shareNote}
                  </p>
                )}
              </div>

              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl border border-champagne-500/30 text-champagne-200 hover:bg-white/5 text-sm font-semibold transition"
              >
                Done &amp; Return to Billing
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
