import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function exportFinancialPdfReport({ branchLabel, summary, bills, expenses }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFillColor(18, 14, 22);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(229, 185, 78);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('GLOW & GO STUDIO — FINANCIAL REPORT', 14, 15);
  doc.setTextColor(244, 182, 194);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Scope: ${branchLabel}  |  Generated: ${new Date().toLocaleString('en-IN')}`, 14, 23);

  autoTable(doc, {
    startY: 40,
    head: [['Financial Metric', 'Amount (INR)']],
    body: [
      ['Gross Sales', `Rs. ${Number(summary.grossSales || 0).toLocaleString('en-IN')}`],
      ['Total Discounts', `Rs. ${Number(summary.totalDiscounts || 0).toLocaleString('en-IN')}`],
      ['Total Refunds', `Rs. ${Number(summary.totalRefunds || 0).toLocaleString('en-IN')}`],
      ['Net Sales (Gross - Discounts - Refunds)', `Rs. ${Number(summary.netSales || 0).toLocaleString('en-IN')}`],
      ['Tax Collected (Separate Liability)', `Rs. ${Number(summary.taxCollected || 0).toLocaleString('en-IN')}`],
      ['Total Operating Expenses', `Rs. ${Number(summary.totalExpenses || 0).toLocaleString('en-IN')}`],
      ['Staff Salary Expenditure', `Rs. ${Number(summary.salaryExpenses || 0).toLocaleString('en-IN')}`],
      ['Net Operating Profit', `Rs. ${Number(summary.netOperatingProfit || 0).toLocaleString('en-IN')}`],
    ],
    headStyles: { fillColor: [27, 21, 34], textColor: [242, 210, 124] },
  });

  if (bills?.length) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 10,
      head: [['Bill No', 'Branch', 'Guest', 'Method', 'Status', 'Total']],
      body: bills.slice(0, 30).map((b) => [
        b.billNo,
        b.branchId,
        b.customerName || 'Walk-in',
        b.paymentMethod,
        b.paymentStatus,
        `Rs. ${Number(b.totalAmount || 0).toLocaleString('en-IN')}`,
      ]),
      headStyles: { fillColor: [27, 21, 34], textColor: [242, 210, 124] },
      styles: { fontSize: 8.5 },
    });
  }

  if (expenses?.length) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 10,
      head: [['Date', 'Branch', 'Category', 'Title', 'Amount']],
      body: expenses.slice(0, 30).map((e) => [
        e.date,
        e.branchId,
        e.category,
        e.title,
        `Rs. ${Number(e.amount || 0).toLocaleString('en-IN')}`,
      ]),
      headStyles: { fillColor: [27, 21, 34], textColor: [242, 210, 124] },
      styles: { fontSize: 8.5 },
    });
  }

  doc.save(`glow-and-go-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportExcelWorkbook({ branchLabel, bills, expenses, staff }) {
  const wb = XLSX.utils.book_new();

  const billRows = (bills || []).map((b) => ({
    BillNo: b.billNo,
    Branch: b.branchId,
    Date: new Date(b.createdAt).toLocaleString('en-IN'),
    Customer: b.customerName || 'Walk-in Customer',
    Phone: b.customerPhone || '',
    Subtotal: b.subtotal,
    Discount: b.discountAmount,
    GST: b.gstAmount,
    Total: b.totalAmount,
    Paid: b.paidAmount,
    Pending: b.pendingAmount,
    PaymentMethod: b.paymentMethod,
    Status: b.paymentStatus,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(billRows), 'Bills');

  const expRows = (expenses || []).map((e) => ({
    Date: e.date,
    Branch: e.branchId,
    Category: e.category,
    Title: e.title,
    Amount: e.amount,
    PaymentMethod: e.paymentMethod,
    Notes: e.notes || '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), 'Expenses');

  const staffRows = (staff || []).map((s) => ({
    EmployeeID: s.employeeId,
    Branch: s.branchId,
    Name: s.name,
    Designation: s.designation,
    MonthlySalary: s.monthlySalary,
    BillsHandled: s.billsHandled || 0,
    RevenueGenerated: s.revenueGenerated || 0,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(staffRows), 'Staff');

  XLSX.writeFile(wb, `glow-and-go-${branchLabel.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function downloadDailyClosingPdf({ closing, bills = [], staff = [], attendance = [] }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(10, 10, 14);
  doc.rect(0, 0, w, 34, 'F');
  doc.setFillColor(230, 179, 75);
  doc.rect(0, 32.5, w, 1.5, 'F');

  doc.setTextColor(243, 201, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('GLOW & GO — END-OF-DAY CLOSING REPORT', 14, 15);
  doc.setTextColor(255, 248, 243);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Branch: ${closing.branchId}  |  Date: ${closing.date}  |  Closed By: ${closing.closedBy || 'Admin'}`, 14, 24);

  autoTable(doc, {
    startY: 42,
    head: [['Cash & Sales Reconciliation', 'Amount (INR)']],
    body: [
      ['Opening Cash in Drawer', `Rs. ${Number(closing.openingCash || 0).toLocaleString('en-IN')}`],
      ['Cash Sales', `Rs. ${Number(closing.cashSales || 0).toLocaleString('en-IN')}`],
      ['UPI Sales', `Rs. ${Number(closing.upiSales || 0).toLocaleString('en-IN')}`],
      ['Card Sales', `Rs. ${Number(closing.cardSales || 0).toLocaleString('en-IN')}`],
      ['Total Sales', `Rs. ${(Number(closing.cashSales || 0) + Number(closing.upiSales || 0) + Number(closing.cardSales || 0)).toLocaleString('en-IN')}`],
      ['Cash Expenses Paid', `Rs. ${Number(closing.cashExpenses || 0).toLocaleString('en-IN')}`],
      ['Expected Cash in Drawer', `Rs. ${Number(closing.expectedCash || 0).toLocaleString('en-IN')}`],
      ['Actual Cash Counted', `Rs. ${Number(closing.actualCash || 0).toLocaleString('en-IN')}`],
      ['Variance', `Rs. ${Number(closing.variance || 0).toLocaleString('en-IN')}`],
    ],
    headStyles: { fillColor: [14, 14, 18], textColor: [243, 201, 105] },
  });

  const dayBills = bills.filter((b) => (b.createdAt || '').slice(0, 10) === closing.date);
  const dayAtt = attendance.filter((a) => a.date === closing.date);
  const presentCnt = dayAtt.filter((a) => a.status === 'Present').length;
  const leaveCnt = dayAtt.filter((a) => a.status === 'Leave' || a.status === 'Absent').length;
  const weekOffCnt = dayAtt.filter((a) => a.status === 'Week-Off').length;

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 8,
    head: [['Daily Operations Summary', 'Count / Details']],
    body: [
      ['Total Bills Generated', String(dayBills.length)],
      ['Active Staff Count', String(staff.length)],
      ['Present Today', String(presentCnt)],
      ['On Leave / Absent', String(leaveCnt)],
      ['Week-Off', String(weekOffCnt)],
      ['Notes', closing.notes || '-'],
    ],
    headStyles: { fillColor: [14, 14, 18], textColor: [243, 201, 105] },
  });

  doc.save(`EOD-Closing-${closing.branchId}-${closing.date}.pdf`);
}
