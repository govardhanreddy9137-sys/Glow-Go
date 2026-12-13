import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';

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

export async function buildReceiptPdf(bill, branch, format = 'a4') {
  const isThermal = format === 'thermal';
  const doc = isThermal
    ? new jsPDF({ unit: 'mm', format: [80, 225] })
    : new jsPDF({ unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = isThermal ? 5 : 16;
  const headerH = isThermal ? 30 : 42;

  doc.setFillColor(10, 10, 14);
  doc.rect(0, 0, pageWidth, headerH, 'F');
  doc.setFillColor(230, 179, 75);
  doc.rect(0, headerH - 1.5, pageWidth, 1.5, 'F');

  const logoData = await loadLogoDataUrl();
  if (logoData) {
    if (isThermal) {
      doc.addImage(logoData, 'JPEG', 5, 4, 18, 18);
    } else {
      doc.addImage(logoData, 'JPEG', 16, 6, 28, 28);
    }
  }

  doc.setTextColor(243, 201, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isThermal ? 11.5 : 20);
  doc.text('INVOICE / RECEIPT', isThermal ? 26 : pageWidth - margin, isThermal ? 12 : 17, {
    align: isThermal ? 'left' : 'right',
  });

  doc.setTextColor(255, 248, 243);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isThermal ? 7 : 10);
  doc.text('Thank you for choosing Glow & Go!', isThermal ? 26 : pageWidth - margin, isThermal ? 17 : 24, {
    align: isThermal ? 'left' : 'right',
  });

  doc.setTextColor(212, 175, 55);
  doc.setFontSize(isThermal ? 6.5 : 8.5);
  const branchLabel = branch?.shortName ? `Branch: ${branch.shortName}  |  ${branch.phone || ''}` : `Branch: ${bill.branchId}`;
  doc.text(branchLabel, isThermal ? 26 : pageWidth - margin, isThermal ? 22 : 31, {
    align: isThermal ? 'left' : 'right',
  });

  let y = headerH + (isThermal ? 6 : 10);

  doc.setTextColor(18, 16, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isThermal ? 8.5 : 11);
  doc.text(`Bill No: ${bill.billNo}`, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isThermal ? 7 : 9.5);
  if (!isThermal) {
    doc.text(`Date: ${new Date(bill.createdAt).toLocaleString('en-IN')}`, pageWidth - margin, y, { align: 'right' });
  } else {
    y += 4;
    doc.text(`Date: ${new Date(bill.createdAt).toLocaleString('en-IN')}`, margin, y);
  }

  if (branch?.address && !isThermal) {
    y += 5;
    doc.setTextColor(95, 90, 95);
    doc.setFontSize(8.5);
    doc.text(branch.address, margin, y);
  }

  if (!bill.isWalkIn && (bill.customerName || bill.customerPhone)) {
    y += isThermal ? 4.5 : 6;
    doc.setTextColor(25, 20, 30);
    doc.setFontSize(isThermal ? 7.5 : 9.5);
    const custParts = [];
    if (bill.customerName && bill.customerName !== 'Walk-in Customer') custParts.push(`Guest: ${bill.customerName}`);
    if (bill.customerPhone) custParts.push(`Mobile: ${bill.customerPhone}`);
    if (custParts.length) {
      doc.text(custParts.join('  |  '), margin, y);
    }
  }

  y += isThermal ? 4 : 6;

  const rows = (bill.items || []).map((item) => [
    item.name,
    String(item.quantity || 1),
    money(item.price),
    money(item.lineTotal),
  ]);

  autoTable(doc, {
    startY: y,
    head: [['DESCRIPTION', 'QTY', 'PRICE', 'AMOUNT']],
    body: rows,
    margin: { left: margin, right: margin },
    theme: 'striped',
    styles: {
      fontSize: isThermal ? 6.5 : 9.5,
      cellPadding: isThermal ? 1.4 : 3,
      textColor: [20, 18, 24],
    },
    headStyles: {
      fillColor: [14, 14, 18],
      textColor: [243, 201, 105],
      fontStyle: 'bold',
    },
    columnStyles: {
      1: { halign: 'center', cellWidth: isThermal ? 8 : 16 },
      2: { halign: 'right', cellWidth: isThermal ? 16 : 28 },
      3: { halign: 'right', cellWidth: isThermal ? 18 : 30 },
    },
  });

  y = doc.lastAutoTable.finalY + (isThermal ? 5 : 8);

  const summaryLines = [['Subtotal', money(bill.subtotal)]];
  if (Number(bill.discountAmount) > 0) {
    summaryLines.push(['Discount', `- ${money(bill.discountAmount)}`]);
  }
  if (Number(bill.gstAmount) > 0) {
    summaryLines.push([`GST (${bill.gstRate}%)`, money(bill.gstAmount)]);
  }
  if (Number(bill.voucherRedeemedAmount) > 0) {
    summaryLines.push([`Glow Pass (${bill.voucherCode})`, `- ${money(bill.voucherRedeemedAmount)}`]);
  }

  doc.setFontSize(isThermal ? 8 : 10);
  doc.setFont('helvetica', 'normal');
  for (const [label, val] of summaryLines) {
    doc.text(label, margin, y);
    doc.text(val, pageWidth - margin, y, { align: 'right' });
    y += isThermal ? 4.5 : 5.5;
  }

  doc.setFillColor(14, 14, 18);
  doc.rect(margin, y, pageWidth - margin * 2, isThermal ? 8 : 10, 'F');
  doc.setTextColor(243, 201, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isThermal ? 9.5 : 12);
  doc.text('TOTAL', margin + 3, y + (isThermal ? 5.5 : 7));
  doc.text(money(bill.totalAmount), pageWidth - margin - 3, y + (isThermal ? 5.5 : 7), { align: 'right' });
  y += isThermal ? 12 : 16;

  doc.setTextColor(25, 20, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isThermal ? 7.5 : 9.5);
  doc.text(`Payment Method: ${bill.paymentMethod}`, margin, y);
  doc.text(`Status: ${bill.paymentStatus.toUpperCase()}`, pageWidth - margin, y, { align: 'right' });

  if (Number(bill.pendingAmount) > 0) {
    y += isThermal ? 4.5 : 5.5;
    doc.setTextColor(180, 40, 60);
    doc.text(`Paid: ${money(bill.paidAmount)}`, margin, y);
    doc.text(`Balance Due: ${money(bill.pendingAmount)}`, pageWidth - margin, y, { align: 'right' });
  }

  y += isThermal ? 8 : 14;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(isThermal ? 7.5 : 10);
  doc.setTextColor(95, 80, 60);
  doc.text('We appreciate your trust and support! — Glow & Go Beauty Studio', pageWidth / 2, y, { align: 'center' });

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
  const lines = [
    '✨ *GLOW & GO BEAUTY STUDIO*',
    'Thank you for visiting us! 💖',
    '',
    'Your payment receipt (Photo & PDF) is ready.',
    '',
    `🏢 *Branch:* ${branchName}`,
    `🧾 *Bill No:* ${bill.billNo}`,
    `💰 *Total:* ₹${Number(bill.totalAmount || 0).toLocaleString('en-IN')}`,
    `💳 *Payment:* ${bill.paymentMethod}`,
    `✅ *Status:* ${bill.paymentStatus}`,
  ];
  if (shareUrl) {
    lines.push('', `🔗 *View Receipt:* ${shareUrl}`);
  }
  lines.push('', 'Thank you for choosing Glow & Go Studio! ❤️');
  return lines.join('\n');
}
