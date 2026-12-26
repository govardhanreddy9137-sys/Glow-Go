import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import QRCode from 'qrcode';

export async function generateReceiptQrDataUrl(url) {
  try {
    return await QRCode.toDataURL(url, {
      width: 180,
      margin: 1,
      color: { dark: '#0b0b0f', light: '#fcfaf5' },
    });
  } catch {
    return null;
  }
}

function money(val) {
  return `Rs. ${Number(val || 0).toLocaleString('en-IN')}`;
}

async function loadLogoDataUrl() {
  try {
    const res = await fetch('/glow-and-go-logo.jpg');
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export const RECEIPT_FORMATS = {
  a4: { label: 'A4 Invoice', widthMm: 210, heightMm: 297, margin: 16, previewMaxW: 'w-full', isThermal: false },
  thermal80: { label: '80mm Thermal', widthMm: 80, heightMm: 225, margin: 5, previewMaxW: 'w-full max-w-[340px]', isThermal: true },
};

function getFormatConfig(format = 'a4') {
  if (format === 'thermal' || format === 'thermal80') return RECEIPT_FORMATS.thermal80;
  return RECEIPT_FORMATS.a4;
}

export async function buildReceiptPdf(bill, branch, format = 'a4') {
  const cfg = getFormatConfig(format);
  const isThermal = cfg.isThermal;
  const isTiny = format === 'thermal35';
  const doc = isThermal
    ? new jsPDF({ unit: 'mm', format: [cfg.widthMm, cfg.heightMm] })
    : new jsPDF({ unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = cfg.margin;
  const headerH = isTiny ? 18 : isThermal ? (cfg.widthMm <= 58 ? 24 : 30) : 42;

  doc.setFillColor(10, 10, 14);
  doc.rect(0, 0, pageWidth, headerH, 'F');
  doc.setFillColor(230, 179, 75);
  doc.rect(0, headerH - 1.2, pageWidth, 1.2, 'F');

  const logoData = await loadLogoDataUrl();
  if (logoData) {
    if (isTiny) {
      doc.addImage(logoData, 'JPEG', (pageWidth - 10) / 2, 2, 10, 10);
    } else if (isThermal) {
      const lSize = cfg.widthMm <= 58 ? 13 : 18;
      doc.addImage(logoData, 'JPEG', margin, 4, lSize, lSize);
    } else {
      doc.addImage(logoData, 'JPEG', 16, 6, 28, 28);
    }
  }

  doc.setTextColor(243, 201, 105);
  doc.setFont('helvetica', 'bold');
  if (isTiny) {
    doc.setFontSize(7.5);
    doc.text('GLOW & GO', pageWidth / 2, 15.2, { align: 'center' });
  } else {
    doc.setFontSize(isThermal ? (cfg.widthMm <= 58 ? 9 : 11.5) : 20);
    const textX = isThermal ? margin + (cfg.widthMm <= 58 ? 16 : 21) : pageWidth - margin;
    doc.text(isThermal ? 'GLOW & GO' : 'INVOICE / RECEIPT', textX, isThermal ? 10 : 17, {
      align: isThermal ? 'left' : 'right',
    });

    doc.setTextColor(255, 248, 243);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isThermal ? (cfg.widthMm <= 58 ? 5.5 : 7) : 10);
    doc.text(isThermal ? 'Ladies Beauty Studio' : 'Thank you for choosing Glow & Go!', textX, isThermal ? 14.5 : 24, {
      align: isThermal ? 'left' : 'right',
    });

    doc.setTextColor(212, 175, 55);
    doc.setFontSize(isThermal ? (cfg.widthMm <= 58 ? 5 : 6.5) : 8.5);
    const branchLabel = branch?.shortName ? `${branch.shortName}${branch.phone ? ` | ${branch.phone}` : ''}` : bill.branchId;
    doc.text(branchLabel, textX, isThermal ? 19 : 31, {
      align: isThermal ? 'left' : 'right',
    });
  }

  let y = headerH + (isTiny ? 3.5 : isThermal ? 5 : 10);

  doc.setTextColor(18, 16, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isTiny ? 5.5 : isThermal ? 7.5 : 11);
  doc.text(`Bill: ${bill.billNo}`, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isTiny ? 4.8 : isThermal ? 6.5 : 9.5);
  if (!isThermal) {
    doc.text(`Date: ${new Date(bill.createdAt).toLocaleString('en-IN')}`, pageWidth - margin, y, { align: 'right' });
  } else {
    y += isTiny ? 2.8 : 3.8;
    doc.text(new Date(bill.createdAt).toLocaleString('en-IN'), margin, y);
  }

  if (branch?.address) {
    y += isTiny ? 2.8 : 4.2;
    doc.setTextColor(95, 90, 95);
    doc.setFontSize(isTiny ? 4.4 : isThermal ? 5.8 : 8.5);
    const wrappedAddr = doc.splitTextToSize(branch.address, pageWidth - margin * 2);
    doc.text(wrappedAddr, margin, y);
    y += wrappedAddr.length * (isTiny ? 2.2 : isThermal ? 2.8 : 3.8);
  }

  if (!bill.isWalkIn && (bill.customerName || bill.customerPhone)) {
    y += isTiny ? 2 : 3.5;
    doc.setTextColor(25, 20, 30);
    doc.setFontSize(isTiny ? 4.6 : isThermal ? 6.5 : 9.5);
    const custParts = [];
    if (bill.customerName && bill.customerName !== 'Walk-in Customer') custParts.push(`${bill.customerName}`);
    if (bill.customerPhone) custParts.push(`${bill.customerPhone}`);
    if (custParts.length) {
      doc.text(doc.splitTextToSize(custParts.join(' | '), pageWidth - margin * 2), margin, y);
      y += isTiny ? 3 : 4.5;
    }
  }

  y += isTiny ? 1.5 : 3;

  const rows = isTiny
    ? (bill.items || []).map((item) => [
        `${item.name} x${item.quantity || 1}`,
        `${Number(item.lineTotal || 0).toLocaleString('en-IN')}`,
      ])
    : (bill.items || []).map((item) => [
        item.name,
        String(item.quantity || 1),
        money(item.price),
        money(item.lineTotal),
      ]);

  autoTable(doc, {
    startY: y,
    head: isTiny ? [['ITEM', 'AMT']] : [['DESCRIPTION', 'QTY', 'PRICE', 'AMOUNT']],
    body: rows,
    margin: { left: margin, right: margin },
    theme: 'striped',
    styles: {
      fontSize: isTiny ? 4.8 : isThermal ? (cfg.widthMm <= 58 ? 5.6 : 6.5) : 9.5,
      cellPadding: isTiny ? 0.9 : isThermal ? 1.2 : 3,
      textColor: [20, 18, 24],
    },
    headStyles: {
      fillColor: [14, 14, 18],
      textColor: [243, 201, 105],
      fontStyle: 'bold',
    },
    columnStyles: isTiny
      ? { 1: { halign: 'right', cellWidth: 10 } }
      : {
          1: { halign: 'center', cellWidth: isThermal ? 7 : 16 },
          2: { halign: 'right', cellWidth: isThermal ? (cfg.widthMm <= 58 ? 12 : 16) : 28 },
          3: { halign: 'right', cellWidth: isThermal ? (cfg.widthMm <= 58 ? 13 : 18) : 30 },
        },
  });

  y = doc.lastAutoTable.finalY + (isTiny ? 3 : isThermal ? 4.5 : 8);

  const fmtVal = (v) => (isTiny ? `${Number(v || 0).toLocaleString('en-IN')}` : money(v));
  const summaryLines = [['Subtotal', fmtVal(bill.subtotal)]];
  if (Number(bill.discountAmount) > 0) {
    summaryLines.push(['Discount', `- ${fmtVal(bill.discountAmount)}`]);
  }
  if (Number(bill.gstAmount) > 0) {
    summaryLines.push([`GST (${bill.gstRate}%)`, fmtVal(bill.gstAmount)]);
  }
  if (Number(bill.voucherRedeemedAmount) > 0) {
    summaryLines.push([`Pass (${bill.voucherCode})`, `- ${fmtVal(bill.voucherRedeemedAmount)}`]);
  }

  doc.setFontSize(isTiny ? 5.2 : isThermal ? 7 : 10);
  doc.setFont('helvetica', 'normal');
  for (const [label, val] of summaryLines) {
    doc.text(label, margin, y);
    doc.text(val, pageWidth - margin, y, { align: 'right' });
    y += isTiny ? 2.8 : isThermal ? 4 : 5.5;
  }

  const barH = isTiny ? 5.5 : isThermal ? 7.5 : 10;
  doc.setFillColor(14, 14, 18);
  doc.rect(margin, y, pageWidth - margin * 2, barH, 'F');
  doc.setTextColor(243, 201, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isTiny ? 6 : isThermal ? 8.5 : 12);
  doc.text('TOTAL', margin + (isTiny ? 1.5 : 3), y + (isTiny ? 3.8 : isThermal ? 5.2 : 7));
  doc.text(fmtVal(bill.totalAmount), pageWidth - margin - (isTiny ? 1.5 : 3), y + (isTiny ? 3.8 : isThermal ? 5.2 : 7), { align: 'right' });
  y += barH + (isTiny ? 3.5 : 5);

  doc.setTextColor(25, 20, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isTiny ? 4.8 : isThermal ? 6.8 : 9.5);
  doc.text(`${bill.paymentMethod}`, margin, y);
  doc.text(`${bill.paymentStatus.toUpperCase()}`, pageWidth - margin, y, { align: 'right' });

  if (Number(bill.pendingAmount) > 0) {
    y += isTiny ? 2.8 : 4.5;
    doc.setTextColor(180, 40, 60);
    doc.text(`Paid: ${fmtVal(bill.paidAmount)}`, margin, y);
    doc.text(`Due: ${fmtVal(bill.pendingAmount)}`, pageWidth - margin, y, { align: 'right' });
  }

  y += isTiny ? 4 : isThermal ? 7 : 14;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(isTiny ? 4.6 : isThermal ? 6.5 : 10);
  doc.setTextColor(95, 80, 60);
  doc.text(isTiny ? 'Thank you! - Glow & Go' : 'Thank you for visiting Glow & Go Studio!', pageWidth / 2, y, { align: 'center' });

  // Embed scannable QR code pointing to live online receipt
  const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://glow-go-liard.vercel.app'}/receipt/${bill.billNo}?t=${bill.shareToken || ''}`;
  const qrDataUrl = await generateReceiptQrDataUrl(shareUrl);
  if (qrDataUrl && !isTiny) {
    const qrSize = isThermal ? 18 : 26;
    const qrY = y + (isThermal ? 3 : 6);
    if (qrY + qrSize < doc.internal.pageSize.getHeight() - 4) {
      doc.addImage(qrDataUrl, 'PNG', (pageWidth - qrSize) / 2, qrY, qrSize, qrSize);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isThermal ? 5.2 : 7.5);
      doc.text('Scan to view digital receipt', pageWidth / 2, qrY + qrSize + 3.5, { align: 'center' });
    }
  }

  return doc;
}

export async function downloadReceiptPdf(bill, branch, format = 'a4') {
  const doc = await buildReceiptPdf(bill, branch, format);
  doc.save(`${bill.billNo}-${format}.pdf`);
}

export async function getReceiptPdfFile(bill, branch) {
  const doc = await buildReceiptPdf(bill, branch, 'a4');
  const blob = doc.output('blob');
  return new File([blob], `${bill.billNo}.pdf`, { type: 'application/pdf' });
}

export async function captureReceiptImageBlob(element) {
  if (!element) return null;
  const canvas = await html2canvas(element, {
    scale: 2.2,
    backgroundColor: '#fcfaf5',
    useCORS: true,
    logging: false,
  });
  return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png', 0.95));
}

export async function getReceiptImageFile(element, billNo) {
  const blob = await captureReceiptImageBlob(element);
  if (!blob) return null;
  return new File([blob], `${billNo}-receipt.png`, { type: 'image/png' });
}

export async function downloadReceiptPhoto(element, billNo) {
  const blob = await captureReceiptImageBlob(element);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${billNo}-receipt.png`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyReceiptPhotoToClipboard(element) {
  const blob = await captureReceiptImageBlob(element);
  if (!blob || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export async function printReceiptOnePage(element, format = 'a4') {
  if (!element) {
    window.print();
    return;
  }
  const cfg = getFormatConfig(format);
  const canvas = await html2canvas(element, {
    scale: cfg.widthMm <= 35 ? 3 : 2.5,
    backgroundColor: '#fcfaf5',
    useCORS: true,
    logging: false,
  });
  const imgDataUrl = canvas.toDataURL('image/png', 1.0);
  const isThermal = cfg.isThermal;
  const pageSizeCss = isThermal ? `${cfg.widthMm}mm auto` : 'A4 portrait';
  const imgWidthCss = isThermal ? `${cfg.widthMm - 2}mm` : '196mm';

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html>
<html>
<head>
  <title>Glow &amp; Go Studio Receipt</title>
  <style>
    @page { size: ${pageSizeCss}; margin: ${isThermal ? '2mm' : '6mm'}; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      background: #ffffff;
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    img {
      display: block;
      width: ${imgWidthCss};
      max-width: 100%;
      max-height: ${isThermal ? 'none' : '282mm'};
      height: auto;
      object-fit: contain;
      page-break-inside: avoid;
      break-inside: avoid;
    }
  </style>
</head>
<body>
  <img id="receipt-img" src="${imgDataUrl}" alt="Receipt" />
</body>
</html>`);
  doc.close();

  const img = doc.getElementById('receipt-img');
  const triggerPrint = () => {
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1000);
    }, 150);
  };
  if (img && !img.complete) {
    img.onload = triggerPrint;
  } else {
    triggerPrint();
  }
}

export async function downloadPayslipPdf(salary, member, branchName) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(10, 10, 14);
  doc.rect(0, 0, w, 40, 'F');
  doc.setFillColor(230, 179, 75);
  doc.rect(0, 38.5, w, 1.5, 'F');

  const logo = await loadLogoDataUrl();
  if (logo) doc.addImage(logo, 'JPEG', 16, 6, 26, 26);

  doc.setTextColor(243, 201, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('EMPLOYEE SALARY PAYSLIP', w - 16, 17, { align: 'right' });

  doc.setTextColor(255, 248, 243);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`GLOW & GO STUDIO · ${branchName || salary.branchId}`, w - 16, 25, { align: 'right' });
  doc.text(`Salary Month: ${salary.month}`, w - 16, 32, { align: 'right' });

  autoTable(doc, {
    startY: 50,
    head: [['Artist / Employee Details', 'Value']],
    body: [
      ['Employee Name', salary.staffName],
      ['Employee ID', member?.employeeId || '-'],
      ['Designation', member?.designation || 'Beauty Studio Specialist'],
      ['Branch', branchName || salary.branchId],
      ['Attendance', `${salary.presentDays} Present / ${salary.workingDays} Working Days (${salary.leaveDays} Leave)`],
      ['Payment Mode & Date', `${salary.paymentMethod} · ${new Date(salary.paidAt || Date.now()).toLocaleDateString('en-IN')}`],
    ],
    headStyles: { fillColor: [14, 14, 18], textColor: [243, 201, 105] },
  });

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 10,
    head: [['Earnings & Deductions', 'Amount (INR)']],
    body: [
      ['Base Monthly Salary', money(salary.baseSalary)],
      [`Overtime Pay (${salary.overtimeHours} hrs)`, money(salary.overtimePay)],
      ['Commission / Performance Bonus', money(Math.max(0, Number(salary.netSalary) - Number(salary.baseSalary) - Number(salary.overtimePay) + Number(salary.deductions)))],
      ['Leave & Other Deductions', `- ${money(salary.deductions)}`],
      ['NET SALARY PAID', money(salary.netSalary)],
    ],
    headStyles: { fillColor: [14, 14, 18], textColor: [243, 201, 105] },
    didParseCell(data) {
      if (data.row.index === 4) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [245, 236, 214];
      }
    },
  });

  doc.save(`Payslip-${salary.staffName.replace(/\s+/g, '-')}-${salary.month}.pdf`);
}

export function buildWhatsAppMessage(bill, branch, shareUrl) {
  const branchName = branch?.shortName || bill.branchId;
  const studioPhone = branch?.phone || '+91 79938 52999';
  const lines = [
    '✨ *GLOW & GO BEAUTY STUDIO*',
    'Thank you for visiting us! 💖',
    '',
    'Your payment receipt (PDF & Photo) is attached.',
    '',
    `🏢 *Branch:* ${branchName}`,
    `📞 *Contact:* ${studioPhone}`,
    `🧾 *Bill No:* ${bill.billNo}`,
    `💰 *Total:* ₹${Number(bill.totalAmount || 0).toLocaleString('en-IN')}`,
    `💳 *Payment:* ${bill.paymentMethod}`,
    `✅ *Status:* ${bill.paymentStatus}`,
  ];
  if (shareUrl) {
    lines.push('', `🔗 *View Receipt:* ${shareUrl}`);
  }
  const reviewUrl = String(branch?.googleReviewUrl || '').trim();
  if (reviewUrl) {
    lines.push('', '⭐ *Loved our service? Please leave us a Google Review:*', reviewUrl);
  }
  lines.push('', 'Thank you for choosing Glow & Go Studio! ❤️');
  return lines.join('\n');
}
