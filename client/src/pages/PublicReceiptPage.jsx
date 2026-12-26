import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { formatDateTime, formatINR } from '../lib/api';
import { downloadReceiptPdf, printReceiptOnePage } from '../lib/pdfReceipt';

export default function PublicReceiptPage() {
  const { billNo } = useParams();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const receiptRef = useRef(null);

  useEffect(() => {
    const token = searchParams.get('t') || '';
    fetch(`/api/bills/public/${encodeURIComponent(billNo)}?t=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Receipt not found');
        setData(j);
      })
      .catch((err) => setError(err.message));
  }, [billNo, searchParams]);

  if (error) {
    return (
      <div className="min-h-[100dvh] bg-[#070709] text-ivory flex items-center justify-center p-4">
        <div className="glass-panel rounded-3xl p-6 max-w-md text-center space-y-2">
          <h1 className="font-display text-2xl font-bold text-rose-300">Receipt Unavailable</h1>
          <p className="text-xs text-ivory/70">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-[100dvh] bg-[#070709] text-champagne-200 flex items-center justify-center text-sm">
        Loading Glow &amp; Go Studio Receipt...
      </div>
    );
  }

  const { bill, branch } = data;

  return (
    <div className="min-h-[100dvh] bg-[#070709] text-ivory flex flex-col items-center justify-center p-4 space-y-4">
      <div className="no-print flex gap-2">
        <button
          onClick={() => printReceiptOnePage(receiptRef.current, 'a4')}
          className="gold-btn px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5"
        >
          <Printer className="w-4 h-4" /> Print Receipt
        </button>
        <button
          onClick={() => downloadReceiptPdf(bill, branch, 'a4')}
          className="px-4 py-2.5 rounded-xl bg-white/10 border border-champagne-400/40 text-champagne-100 text-xs font-bold flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" /> Download PDF
        </button>
      </div>

      <div ref={receiptRef} className="print-only-container w-full max-w-md bg-[#faf8f4] text-[#141216] rounded-2xl overflow-hidden shadow-2xl border-2 border-champagne-400/70">
        <div className="bg-[#070709] text-ivory px-5 py-4 border-b-[3px] border-champagne-400 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/glow-and-go-logo.jpg"
              alt="Glow & Go"
              className="w-14 h-14 rounded-full object-cover border-2 border-champagne-400"
            />
            <div>
              <h1 className="font-display text-lg font-bold text-champagne-300">GLOW &amp; GO</h1>
              <p className="text-[9px] uppercase tracking-widest text-champagne-200/75">Beauty Studio</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-display text-lg font-bold text-champagne-200">INVOICE / RECEIPT</p>
            <p className="text-[10px] text-ivory/75">{branch?.shortName || bill.branchId} Branch</p>
          </div>
        </div>

        <div className="p-5 text-xs space-y-3">
          <div className="flex justify-between border-b border-neutral-300 pb-2">
            <div>
              <p className="font-bold">Invoice #: {bill.billNo}</p>
              {branch?.address && <p className="text-[10px] text-neutral-600">{branch.address}</p>}
            </div>
            <p className="text-neutral-600">{formatDateTime(bill.createdAt)}</p>
          </div>

          {!bill.isWalkIn && bill.customerName && bill.customerName !== 'Walk-in Customer' && (
            <p className="text-neutral-800 font-medium">Guest: {bill.customerName}</p>
          )}

          <table className="w-full">
            <thead>
              <tr className="bg-[#0e0e12] text-champagne-200 text-left text-[10px] uppercase">
                <th className="py-1.5 px-2">Description</th>
                <th className="py-1.5 px-2 text-center">Qty</th>
                <th className="py-1.5 px-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {(bill.items || []).map((i, idx) => (
                <tr key={idx}>
                  <td className="py-2 px-2 font-semibold">{i.name}</td>
                  <td className="py-2 px-2 text-center">{i.quantity}</td>
                  <td className="py-2 px-2 text-right font-bold">{formatINR(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-neutral-300 pt-2 space-y-1">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatINR(bill.subtotal)}</span>
            </div>
            {Number(bill.discountAmount) > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>Discount</span>
                <span>- {formatINR(bill.discountAmount)}</span>
              </div>
            )}
            {Number(bill.gstAmount) > 0 && (
              <div className="flex justify-between">
                <span>GST ({bill.gstRate}%)</span>
                <span>{formatINR(bill.gstAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm bg-[#0e0e12] text-champagne-200 px-3 py-2 rounded-lg">
              <span>TOTAL</span>
              <span>{formatINR(bill.totalAmount)}</span>
            </div>
          </div>

          <div className="flex justify-between items-center bg-neutral-200/70 px-3 py-2 rounded-xl font-bold">
            <span>{bill.paymentMethod}</span>
            <span className="text-emerald-700 uppercase">{bill.paymentStatus}</span>
          </div>
        </div>

        <div className="bg-[#070709] text-champagne-200 px-4 py-2.5 text-center border-t-2 border-champagne-400 text-[11px]">
          Thank you for choosing Glow &amp; Go Beauty Studio! ✨
        </div>
      </div>
    </div>
  );
}
