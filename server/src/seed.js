import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { db } from './config/db.js';

export function resolveDefaultServiceImage(name = '', category = '') {
  const n = name.toLowerCase();
  if (n.includes('royal bridal')) {
    return '/images/services/bridal-makeup.jpg';
  }
  if (category === 'Makeup Services') {
    return '/images/services/party-makeup.jpg';
  }
  if (category === 'Hair Services') {
    return '/images/services/hair-services.jpg';
  }
  if (category === 'Skin & Facial') {
    return '/images/services/skin-facial.jpg';
  }
  if (category === 'Nail & Hand Care') {
    return '/images/services/nail-care.jpg';
  }
  if (category === 'Beauty & Grooming') {
    return '/images/services/beauty-grooming.jpg';
  }
  if (category === 'Bridal Packages') {
    return '/images/services/bridal-package.jpg';
  }
  if (category === 'Studio Products') {
    return '/images/services/studio-products.jpg';
  }
  return '/images/services/party-makeup.jpg';
}

export async function backfillServiceImages() {
  const services = await db.find('services', {});
  for (const svc of services) {
    if (!svc.image || (svc.category === 'Makeup Services' && !svc.name.toLowerCase().includes('royal bridal') && !svc.image.startsWith('/uploads/'))) {
      const nextImg = resolveDefaultServiceImage(svc.name, svc.category);
      if (svc.image !== nextImg) {
        await db.updateOne('services', { id: svc.id }, { image: nextImg });
      }
    }
  }
  const staff = await db.find('staff', {});
  for (const s of staff) {
    if (s.commissionPercent === undefined) {
      await db.updateOne('staff', { id: s.id }, {
        commissionPercent: (s.designation || '').toLowerCase().includes('bridal') ? 10 : 5,
      });
    }
  }
  const voucherCount = await db.count('vouchers');
  if (voucherCount === 0) {
    await db.insertMany('vouchers', [
      {
        id: uuid(),
        branchId: 'nidadavole',
        code: 'GG-NID-101',
        title: 'Pre-Bridal 4-Sitting Glow Pass',
        voucherType: 'Glow Pass',
        customerName: 'Sravani Reddy',
        customerPhone: '9848123451',
        totalValue: 10000,
        remainingBalance: 7500,
        sessionsTotal: 4,
        sessionsUsed: 1,
        status: 'Active',
        expiresAt: '2027-06-30',
        createdBy: 'System',
        createdAt: new Date().toISOString(),
      },
      {
        id: uuid(),
        branchId: 'tadepalligudem',
        code: 'GG-TPG-101',
        title: 'Luxury Salon Gift Voucher',
        voucherType: 'Gift Voucher',
        customerName: 'Meghana Chowdary',
        customerPhone: '9848123461',
        totalValue: 5000,
        remainingBalance: 5000,
        sessionsTotal: 2,
        sessionsUsed: 0,
        status: 'Active',
        expiresAt: '2027-06-30',
        createdBy: 'System',
        createdAt: new Date().toISOString(),
      },
    ]);
  }
  const apptCount = await db.count('appointments');
  if (apptCount === 0) {
    const today = dateStrDaysAgo(0);
    const tomorrow = dateStrDaysAgo(-1);
    await db.insertMany('appointments', [
      {
        id: uuid(),
        branchId: 'nidadavole',
        bookingCode: 'BK-NID-0101',
        customerName: 'Anusha Reddy',
        customerPhone: '9848055101',
        date: today,
        timeSlot: '14:30',
        station: 'Bridal Suite',
        staffId: 'stf-nid-1',
        staffName: 'Kavya Sri',
        services: [{ serviceId: 'seed-1', name: 'Royal Bridal Makeup', category: 'Makeup Services', itemType: 'service', price: 15000, quantity: 1 }],
        estimatedTotal: 15000,
        advancePaid: 5000,
        status: 'In Chair',
        notes: 'Silk saree draping included',
        checkedInAt: new Date().toISOString(),
        completedBillId: null,
        createdBy: 'System',
        createdAt: new Date().toISOString(),
      },
      {
        id: uuid(),
        branchId: 'nidadavole',
        bookingCode: 'BK-NID-0102',
        customerName: 'Pravallika V',
        customerPhone: '9848055102',
        date: tomorrow,
        timeSlot: '11:00',
        station: 'Facial Sanctuary',
        staffId: 'stf-nid-3',
        staffName: 'Bhavani Devi',
        services: [{ serviceId: 'seed-2', name: '24K Gold Radiance Facial', category: 'Skin & Facial', itemType: 'service', price: 2200, quantity: 1 }],
        estimatedTotal: 2200,
        advancePaid: 0,
        status: 'Scheduled',
        notes: 'Pre-wedding glow',
        checkedInAt: null,
        completedBillId: null,
        createdBy: 'System',
        createdAt: new Date().toISOString(),
      },
      {
        id: uuid(),
        branchId: 'tadepalligudem',
        bookingCode: 'BK-TPG-0101',
        customerName: 'Keerthi Varma',
        customerPhone: '9848123460',
        date: today,
        timeSlot: '15:00',
        station: 'Hair Spa Chair 1',
        staffId: 'stf-tpg-3',
        staffName: 'Likhitha Nair',
        services: [{ serviceId: 'seed-3', name: 'Keratin Smoothness Therapy', category: 'Hair Services', itemType: 'service', price: 4800, quantity: 1 }],
        estimatedTotal: 4800,
        advancePaid: 1000,
        status: 'In Chair',
        notes: '',
        checkedInAt: new Date().toISOString(),
        completedBillId: null,
        createdBy: 'System',
        createdAt: new Date().toISOString(),
      },
    ]);
  }
}

const LADIES_SERVICES_CATALOG = [
  // Hair Services
  { name: 'Signature Haircut & Blowdry', category: 'Hair Services', itemType: 'service', price: 650, durationMins: 45, description: 'Precision layered cut with nourishing blowdry styling' },
  { name: 'Moroccan Argan Hair Spa', category: 'Hair Services', itemType: 'service', price: 1200, durationMins: 60, description: 'Deep conditioning steam spa for silky frizz-free hair' },
  { name: 'Global Hair Colouring', category: 'Hair Services', itemType: 'service', price: 3200, durationMins: 120, description: 'Ammonia-free rich luminous shade application' },
  { name: 'Keratin Smoothness Therapy', category: 'Hair Services', itemType: 'service', price: 4800, durationMins: 150, description: 'Long-lasting silk keratin smoothing treatment' },
  { name: 'Olaplex Bond Repair Treatment', category: 'Hair Services', itemType: 'service', price: 1800, durationMins: 50, description: 'Intensive molecular hair repair & shine boost' },

  // Skin & Facial
  { name: '24K Gold Radiance Facial', category: 'Skin & Facial', itemType: 'service', price: 2200, durationMins: 75, description: 'Illuminating gold-leaf facial for bridal & festive glow' },
  { name: 'Hydra Dew Cleanup', category: 'Skin & Facial', itemType: 'service', price: 850, durationMins: 40, description: 'Gentle pore cleansing & hydration therapy' },
  { name: 'Pearl Skin Polishing', category: 'Skin & Facial', itemType: 'service', price: 1600, durationMins: 60, description: 'Exfoliating brightening polish for even-toned radiance' },
  { name: 'De-Tan Rose Face Therapy', category: 'Skin & Facial', itemType: 'service', price: 950, durationMins: 45, description: 'Cooling rose & saffron tan removal mask' },
  { name: 'Bridal Pre-Glow Hydra Facial', category: 'Skin & Facial', itemType: 'service', price: 3500, durationMins: 90, description: 'Multi-step glass-skin facial ritual for brides' },

  // Makeup Services
  { name: 'Royal Bridal Makeup', category: 'Makeup Services', itemType: 'service', price: 15000, durationMins: 180, description: 'Full couture bridal makeup, lashes & dupatta setting' },
  { name: 'Engagement Glam Makeup', category: 'Makeup Services', itemType: 'service', price: 7500, durationMins: 120, description: 'Soft-glam luminous look with hairstyling' },
  { name: 'Party & Festive Makeup', category: 'Makeup Services', itemType: 'service', price: 3500, durationMins: 75, description: 'Long-wear dewy party look with sleek curls' },
  { name: 'Reception Couture Makeup', category: 'Makeup Services', itemType: 'service', price: 9500, durationMins: 150, description: 'Statement evening eyes & sculpted glow finish' },
  { name: 'HD Airbrush Makeup', category: 'Makeup Services', itemType: 'service', price: 12000, durationMins: 150, description: 'Camera-ready sweat-proof airbrush complexion' },

  // Nail & Hand Care
  { name: 'Rosewater Luxury Manicure', category: 'Nail & Hand Care', itemType: 'service', price: 650, durationMins: 40, description: 'Cuticle care, scrub, massage & glossy polish' },
  { name: 'Crystal Spa Pedicure', category: 'Nail & Hand Care', itemType: 'service', price: 950, durationMins: 50, description: 'Soothing foot soak, heel buff & rose petal mask' },
  { name: 'Champagne Gel Nail Art', category: 'Nail & Hand Care', itemType: 'service', price: 1400, durationMins: 60, description: 'UV gel colour with bespoke shimmer & stone art' },
  { name: 'Acrylic Nail Extensions', category: 'Nail & Hand Care', itemType: 'service', price: 2400, durationMins: 90, description: 'Custom-shaped sculpted extensions with French/ombre finish' },

  // Beauty & Grooming
  { name: 'Eyebrow Threading & Shaping', category: 'Beauty & Grooming', itemType: 'service', price: 80, durationMins: 15, description: 'Precision organic cotton threading arch sculpting' },
  { name: 'Full Arms & Legs Rica Waxing', category: 'Beauty & Grooming', itemType: 'service', price: 1100, durationMins: 50, description: 'Gentle Italian white-chocolate wax with soothing oil' },
  { name: 'Herbal Gold Bleach', category: 'Beauty & Grooming', itemType: 'service', price: 450, durationMins: 25, description: 'Mild saffron cream bleach for instant brightness' },
  { name: 'Upper-Lip & Chin Threading', category: 'Beauty & Grooming', itemType: 'service', price: 70, durationMins: 10, description: 'Quick gentle facial threading' },

  // Bridal Packages
  { name: 'Complete Bridal Couture Package', category: 'Bridal Packages', itemType: 'service', price: 24000, durationMins: 240, description: 'Bridal HD makeup, hairstyling, saree draping, manicure & pre-glow facial' },
  { name: 'Pre-Bridal Radiance Ritual', category: 'Bridal Packages', itemType: 'service', price: 8900, durationMins: 180, description: 'Full body polishing, Rica wax, hair spa & 24K facial' },
  { name: 'Saree Draping & Floral Bun', category: 'Bridal Packages', itemType: 'service', price: 1500, durationMins: 45, description: 'Traditional silk saree pleating & fresh jasmine hairstyling' },

  // Studio Products
  { name: 'Glow & Go Argan Silk Serum (100ml)', category: 'Studio Products', itemType: 'product', price: 790, durationMins: 0, description: 'Lightweight shine & heat-protection hair elixir' },
  { name: 'Rosehip & Gold Glow Face Oil', category: 'Studio Products', itemType: 'product', price: 1150, durationMins: 0, description: 'Night-repair botanical facial serum' },
  { name: 'Keratin Repair Masque Jar', category: 'Studio Products', itemType: 'product', price: 950, durationMins: 0, description: 'Salon-grade weekly protein hair mask' },
  { name: 'Velvet Matte Bridal Lip Trio', category: 'Studio Products', itemType: 'product', price: 1350, durationMins: 0, description: 'Transfer-proof rose, berry & nude shades' },
];

function daysAgoIso(daysAgo, hour = 12, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateStrDaysAgo(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export async function seedIfEmpty() {
  const branchCount = await db.count('branches');
  if (branchCount > 0) {
    return;
  }

  console.log('[Seed] Initializing Glow & Go Studio multi-branch ladies salon dataset...');

  // Settings
  await db.insert('settings', {
    id: 'global-settings',
    studioName: 'GLOW & GO STUDIO',
    tagline: 'Exclusive Ladies Beauty Salon & Makeup Studio',
    defaultGstRate: 0,
    discountAuthThresholdPercent: 20,
    currencySymbol: '₹',
    whatsappFooter: 'Thank you for choosing Glow & Go Studio! ✨💖',
  });

  // Branches
  const branches = [
    {
      id: 'nidadavole',
      code: 'NID',
      name: 'Glow & Go Studio – Nidadavole',
      shortName: 'Nidadavole',
      address: '2nd Floor, Gold Plaza, Main Road, Nidadavole, AP 534301',
      phone: '+91 98480 11223',
      gstin: '37AABCG8821N1Z5',
      invoicePrefix: 'GG-NID',
      invoiceCounter: 112,
      openingCash: 5000,
      isActive: true,
    },
    {
      id: 'tadepalligudem',
      code: 'TPG',
      name: 'Glow & Go Studio – Tadepalligudem',
      shortName: 'Tadepalligudem',
      address: '1st Floor, Pearl Arcade, Town Hall Road, Tadepalligudem, AP 534101',
      phone: '+91 98480 44556',
      gstin: '37AABCG8821T1Z2',
      invoicePrefix: 'GG-TPG',
      invoiceCounter: 109,
      openingCash: 5000,
      isActive: true,
    },
  ];
  await db.insertMany('branches', branches);

  // Users
  const superHash = await bcrypt.hash('Admin@123', 10);
  const branchHash = await bcrypt.hash('Glow@123', 10);
  await db.insertMany('users', [
    {
      id: 'user-superadmin',
      name: 'Lakshmi Prasanna (Super Admin)',
      email: 'superadmin@glowandgo.studio',
      passwordHash: superHash,
      role: 'superadmin',
      branchId: null,
      phone: '+91 98480 00001',
      isActive: true,
    },
    {
      id: 'user-nid-admin',
      name: 'Ananya Rao (Nidadavole)',
      email: 'nidadavole@glowandgo.studio',
      passwordHash: branchHash,
      role: 'branch_admin',
      branchId: 'nidadavole',
      phone: '+91 98480 11223',
      isActive: true,
    },
    {
      id: 'user-tpg-admin',
      name: 'Divya Sharma (Tadepalligudem)',
      email: 'tadepalligudem@glowandgo.studio',
      passwordHash: branchHash,
      role: 'branch_admin',
      branchId: 'tadepalligudem',
      phone: '+91 98480 44556',
      isActive: true,
    },
  ]);

  // Services for both branches identically
  const serviceDocs = [];
  for (const branchId of ['nidadavole', 'tadepalligudem']) {
    for (const s of LADIES_SERVICES_CATALOG) {
      serviceDocs.push({
        id: uuid(),
        branchId,
        ...s,
        taxRate: 0,
        image: resolveDefaultServiceImage(s.name, s.category),
        isActive: true,
      });
    }
  }
  await db.insertMany('services', serviceDocs);

  // Customers (optional registered VIPs)
  const customers = [
    { id: 'cust-nid-1', branchId: 'nidadavole', customerCode: 'CUS-NID-001', name: 'Harika Devi', phone: '9848123450', email: '', notes: 'Prefers rosehip facial', visitsCount: 4, totalSpent: 12400, lastVisitAt: daysAgoIso(0, 11) },
    { id: 'cust-nid-2', branchId: 'nidadavole', customerCode: 'CUS-NID-002', name: 'Sravani Reddy', phone: '9848123451', email: '', notes: 'Bridal booking December', visitsCount: 2, totalSpent: 18500, lastVisitAt: daysAgoIso(1, 16) },
    { id: 'cust-tpg-1', branchId: 'tadepalligudem', customerCode: 'CUS-TPG-001', name: 'Keerthi Varma', phone: '9848123460', email: '', notes: 'Keratin maintenance', visitsCount: 3, totalSpent: 9800, lastVisitAt: daysAgoIso(0, 12) },
    { id: 'cust-tpg-2', branchId: 'tadepalligudem', customerCode: 'CUS-TPG-002', name: 'Meghana Chowdary', phone: '9848123461', email: '', notes: 'Gel nails regular', visitsCount: 5, totalSpent: 7600, lastVisitAt: daysAgoIso(2, 15) },
  ];
  await db.insertMany('customers', customers);

  // Staff for both branches
  const staffDocs = [
    { id: 'stf-nid-1', branchId: 'nidadavole', employeeId: 'GGN-01', name: 'Kavya Sri', designation: 'Senior Bridal Makeup Artist', phone: '9849011001', monthlySalary: 24000, joiningDate: '2025-02-10', isActive: true },
    { id: 'stf-nid-2', branchId: 'nidadavole', employeeId: 'GGN-02', name: 'Swathi Kumari', designation: 'Lead Hair Stylist', phone: '9849011002', monthlySalary: 18000, joiningDate: '2025-04-01', isActive: true },
    { id: 'stf-nid-3', branchId: 'nidadavole', employeeId: 'GGN-03', name: 'Bhavani Devi', designation: 'Skin & Facial Specialist', phone: '9849011003', monthlySalary: 16000, joiningDate: '2025-06-15', isActive: true },
    { id: 'stf-tpg-1', branchId: 'tadepalligudem', employeeId: 'GGT-01', name: 'Mounika Raju', designation: 'Senior Bridal Makeup Artist', phone: '9849022001', monthlySalary: 23000, joiningDate: '2025-03-01', isActive: true },
    { id: 'stf-tpg-2', branchId: 'tadepalligudem', employeeId: 'GGT-02', name: 'Padma Priya', designation: 'Nail & Beauty Technician', phone: '9849022002', monthlySalary: 15500, joiningDate: '2025-05-12', isActive: true },
    { id: 'stf-tpg-3', branchId: 'tadepalligudem', employeeId: 'GGT-03', name: 'Likhitha Nair', designation: 'Hair & Keratin Expert', phone: '9849022003', monthlySalary: 17500, joiningDate: '2025-07-01', isActive: true },
  ];
  await db.insertMany('staff', staffDocs);

  // Attendance for today and yesterday
  const todayStr = dateStrDaysAgo(0);
  const yestStr = dateStrDaysAgo(1);
  const attendanceDocs = [
    { id: uuid(), branchId: 'nidadavole', staffId: 'stf-nid-1', date: todayStr, status: 'Present', checkIn: '09:30', checkOut: '', isLate: false, overtimeHours: 1, notes: 'Bridal morning slot' },
    { id: uuid(), branchId: 'nidadavole', staffId: 'stf-nid-2', date: todayStr, status: 'Present', checkIn: '09:45', checkOut: '', isLate: false, overtimeHours: 0, notes: '' },
    { id: uuid(), branchId: 'nidadavole', staffId: 'stf-nid-3', date: todayStr, status: 'Present', checkIn: '10:15', checkOut: '', isLate: true, overtimeHours: 0, notes: '15 mins late' },
    { id: uuid(), branchId: 'tadepalligudem', staffId: 'stf-tpg-1', date: todayStr, status: 'Present', checkIn: '09:35', checkOut: '', isLate: false, overtimeHours: 0.5, notes: '' },
    { id: uuid(), branchId: 'tadepalligudem', staffId: 'stf-tpg-2', date: todayStr, status: 'Present', checkIn: '09:50', checkOut: '', isLate: false, overtimeHours: 0, notes: '' },
    { id: uuid(), branchId: 'tadepalligudem', staffId: 'stf-tpg-3', date: todayStr, status: 'Leave', checkIn: '', checkOut: '', isLate: false, overtimeHours: 0, notes: 'Family function' },
    { id: uuid(), branchId: 'nidadavole', staffId: 'stf-nid-1', date: yestStr, status: 'Present', checkIn: '09:30', checkOut: '20:30', isLate: false, overtimeHours: 1.5, notes: '' },
    { id: uuid(), branchId: 'tadepalligudem', staffId: 'stf-tpg-1', date: yestStr, status: 'Present', checkIn: '09:30', checkOut: '20:00', isLate: false, overtimeHours: 1, notes: '' },
  ];
  await db.insertMany('attendance', attendanceDocs);

  // Start with 0 bills (₹0 income) — live bills will populate revenue
  const sampleBills = [];
  await db.insertMany('bills', sampleBills);
    // Nidadavole Today
    {
      id: uuid(), billNo: 'GG-NID-000110', shareToken: 'nid110', branchId: 'nidadavole',
      customerId: 'cust-nid-1', customerName: 'Harika Devi', customerPhone: '9848123450', isWalkIn: false,
      items: [
        { serviceId: 's1', name: '24K Gold Radiance Facial', category: 'Skin & Facial', itemType: 'service', price: 2200, quantity: 1, discount: 0, lineTotal: 2200 },
        { serviceId: 's2', name: 'Eyebrow Threading & Shaping', category: 'Beauty & Grooming', itemType: 'service', price: 80, quantity: 1, discount: 0, lineTotal: 80 },
      ],
      subtotal: 2280, discountType: 'fixed', discountValue: 80, discountAmount: 80, gstRate: 0, gstAmount: 0,
      totalAmount: 2200, paidAmount: 2200, pendingAmount: 0, paymentMethod: 'UPI', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 2200, method: 'UPI', paidAt: daysAgoIso(0, 10, 30), note: 'Initial payment' }],
      refundAmount: 0, staffName: 'Bhavani Devi', createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(0, 10, 30), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-NID-000111', shareToken: 'nid111', branchId: 'nidadavole',
      customerId: null, customerName: 'Walk-in Customer', customerPhone: '', isWalkIn: true,
      items: [
        { serviceId: 's3', name: 'Moroccan Argan Hair Spa', category: 'Hair Services', itemType: 'service', price: 1200, quantity: 1, discount: 0, lineTotal: 1200 },
        { serviceId: 's4', name: 'Signature Haircut & Blowdry', category: 'Hair Services', itemType: 'service', price: 650, quantity: 1, discount: 0, lineTotal: 650 },
      ],
      subtotal: 1850, discountType: 'fixed', discountValue: 0, discountAmount: 0, gstRate: 0, gstAmount: 0,
      totalAmount: 1850, paidAmount: 1850, pendingAmount: 0, paymentMethod: 'Cash', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 1850, method: 'Cash', paidAt: daysAgoIso(0, 11, 45), note: 'Initial payment' }],
      refundAmount: 0, staffName: 'Swathi Kumari', createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(0, 11, 45), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-NID-000112', shareToken: 'nid112', branchId: 'nidadavole',
      customerId: null, customerName: 'Walk-in Customer', customerPhone: '', isWalkIn: true,
      items: [
        { serviceId: 's5', name: 'Party & Festive Makeup', category: 'Makeup Services', itemType: 'service', price: 3500, quantity: 1, discount: 0, lineTotal: 3500 },
        { serviceId: 's6', name: 'Saree Draping & Floral Bun', category: 'Bridal Packages', itemType: 'service', price: 1500, quantity: 1, discount: 0, lineTotal: 1500 },
      ],
      subtotal: 5000, discountType: 'percent', discountValue: 10, discountAmount: 500, gstRate: 0, gstAmount: 0,
      totalAmount: 4500, paidAmount: 4500, pendingAmount: 0, paymentMethod: 'Card', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 4500, method: 'Card', paidAt: daysAgoIso(0, 12, 10), note: 'Initial payment' }],
      refundAmount: 0, staffName: 'Kavya Sri', createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(0, 12, 10), whatsappShares: [],
    },
    // Nidadavole Yesterday & Earlier this week/month
    {
      id: uuid(), billNo: 'GG-NID-000108', shareToken: 'nid108', branchId: 'nidadavole',
      customerId: 'cust-nid-2', customerName: 'Sravani Reddy', customerPhone: '9848123451', isWalkIn: false,
      items: [{ serviceId: 's7', name: 'Royal Bridal Makeup', category: 'Makeup Services', itemType: 'service', price: 15000, quantity: 1, discount: 0, lineTotal: 15000 }],
      subtotal: 15000, discountType: 'fixed', discountValue: 1000, discountAmount: 1000, gstRate: 0, gstAmount: 0,
      totalAmount: 14000, paidAmount: 10000, pendingAmount: 4000, paymentMethod: 'UPI', paymentStatus: 'Partial',
      paymentHistory: [{ amount: 10000, method: 'UPI', paidAt: daysAgoIso(1, 16), note: 'Advance booking' }],
      refundAmount: 0, staffName: 'Kavya Sri', createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(1, 16), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-NID-000107', shareToken: 'nid107', branchId: 'nidadavole',
      customerId: null, customerName: 'Walk-in Customer', customerPhone: '', isWalkIn: true,
      items: [{ serviceId: 's8', name: 'Keratin Smoothness Therapy', category: 'Hair Services', itemType: 'service', price: 4800, quantity: 1, discount: 0, lineTotal: 4800 }],
      subtotal: 4800, discountType: 'fixed', discountValue: 0, discountAmount: 0, gstRate: 0, gstAmount: 0,
      totalAmount: 4800, paidAmount: 4800, pendingAmount: 0, paymentMethod: 'UPI', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 4800, method: 'UPI', paidAt: daysAgoIso(3, 14), note: 'Full payment' }],
      refundAmount: 0, staffName: 'Swathi Kumari', createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(3, 14), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-NID-000106', shareToken: 'nid106', branchId: 'nidadavole',
      customerId: null, customerName: 'Walk-in Customer', customerPhone: '', isWalkIn: true,
      items: [{ serviceId: 's9', name: 'Complete Bridal Couture Package', category: 'Bridal Packages', itemType: 'service', price: 24000, quantity: 1, discount: 0, lineTotal: 24000 }],
      subtotal: 24000, discountType: 'fixed', discountValue: 1500, discountAmount: 1500, gstRate: 0, gstAmount: 0,
      totalAmount: 22500, paidAmount: 22500, pendingAmount: 0, paymentMethod: 'UPI', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 22500, method: 'UPI', paidAt: daysAgoIso(6, 11), note: 'Full payment' }],
      refundAmount: 0, staffName: 'Kavya Sri', createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(6, 11), whatsappShares: [],
    },

    // Tadepalligudem Today & Earlier
    {
      id: uuid(), billNo: 'GG-TPG-000108', shareToken: 'tpg108', branchId: 'tadepalligudem',
      customerId: 'cust-tpg-1', customerName: 'Keerthi Varma', customerPhone: '9848123460', isWalkIn: false,
      items: [
        { serviceId: 's10', name: 'Champagne Gel Nail Art', category: 'Nail & Hand Care', itemType: 'service', price: 1400, quantity: 1, discount: 0, lineTotal: 1400 },
        { serviceId: 's11', name: 'Crystal Spa Pedicure', category: 'Nail & Hand Care', itemType: 'service', price: 950, quantity: 1, discount: 0, lineTotal: 950 },
      ],
      subtotal: 2350, discountType: 'fixed', discountValue: 150, discountAmount: 150, gstRate: 0, gstAmount: 0,
      totalAmount: 2200, paidAmount: 2200, pendingAmount: 0, paymentMethod: 'UPI', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 2200, method: 'UPI', paidAt: daysAgoIso(0, 11, 15), note: 'Full payment' }],
      refundAmount: 0, staffName: 'Padma Priya', createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(0, 11, 15), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-TPG-000109', shareToken: 'tpg109', branchId: 'tadepalligudem',
      customerId: null, customerName: 'Walk-in Customer', customerPhone: '', isWalkIn: true,
      items: [
        { serviceId: 's12', name: 'Full Arms & Legs Rica Waxing', category: 'Beauty & Grooming', itemType: 'service', price: 1100, quantity: 1, discount: 0, lineTotal: 1100 },
        { serviceId: 's13', name: 'Hydra Dew Cleanup', category: 'Skin & Facial', itemType: 'service', price: 850, quantity: 1, discount: 0, lineTotal: 850 },
        { serviceId: 's14', name: 'Glow & Go Argan Silk Serum (100ml)', category: 'Studio Products', itemType: 'product', price: 790, quantity: 1, discount: 0, lineTotal: 790 },
      ],
      subtotal: 2740, discountType: 'fixed', discountValue: 0, discountAmount: 0, gstRate: 0, gstAmount: 0,
      totalAmount: 2740, paidAmount: 2740, pendingAmount: 0, paymentMethod: 'Cash', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 2740, method: 'Cash', paidAt: daysAgoIso(0, 12, 5), note: 'Full payment' }],
      refundAmount: 0, staffName: 'Mounika Raju', createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(0, 12, 5), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-TPG-000106', shareToken: 'tpg106', branchId: 'tadepalligudem',
      customerId: 'cust-tpg-2', customerName: 'Meghana Chowdary', customerPhone: '9848123461', isWalkIn: false,
      items: [{ serviceId: 's15', name: 'Engagement Glam Makeup', category: 'Makeup Services', itemType: 'service', price: 7500, quantity: 1, discount: 0, lineTotal: 7500 }],
      subtotal: 7500, discountType: 'fixed', discountValue: 500, discountAmount: 500, gstRate: 0, gstAmount: 0,
      totalAmount: 7000, paidAmount: 7000, pendingAmount: 0, paymentMethod: 'Card', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 7000, method: 'Card', paidAt: daysAgoIso(1, 14), note: 'Full payment' }],
      refundAmount: 0, staffName: 'Mounika Raju', createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(1, 14), whatsappShares: [],
    },
    {
      id: uuid(), billNo: 'GG-TPG-000105', shareToken: 'tpg105', branchId: 'tadepalligudem',
      customerId: null, customerName: 'Walk-in Customer', customerPhone: '', isWalkIn: true,
      items: [{ serviceId: 's16', name: 'HD Airbrush Makeup', category: 'Makeup Services', itemType: 'service', price: 12000, quantity: 1, discount: 0, lineTotal: 12000 }],
      subtotal: 12000, discountType: 'fixed', discountValue: 0, discountAmount: 0, gstRate: 0, gstAmount: 0,
      totalAmount: 12000, paidAmount: 12000, pendingAmount: 0, paymentMethod: 'UPI', paymentStatus: 'Paid',
      paymentHistory: [{ amount: 12000, method: 'UPI', paidAt: daysAgoIso(4, 17), note: 'Full payment' }],
      refundAmount: 0, staffName: 'Mounika Raju', createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(4, 17), whatsappShares: [],
    },
  ];
  await db.insertMany('bills', sampleBills);

  // Expenses for both branches
  const expenses = [
    { id: uuid(), branchId: 'nidadavole', category: 'Shop rent', title: 'Monthly Studio Rent - Nidadavole', amount: 18000, paymentMethod: 'UPI', date: dateStrDaysAgo(5), notes: 'December rent', salaryRecordId: null, createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(5, 10) },
    { id: uuid(), branchId: 'nidadavole', category: 'Electricity', title: 'APEPDCL Electricity Bill', amount: 3400, paymentMethod: 'UPI', date: dateStrDaysAgo(2), notes: 'AC & lighting', salaryRecordId: null, createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(2, 11) },
    { id: uuid(), branchId: 'nidadavole', category: 'Products and materials', title: 'Rica Wax & Facial Kits Restock', amount: 5200, paymentMethod: 'Cash', date: dateStrDaysAgo(0), notes: 'Salon consumables', salaryRecordId: null, createdBy: 'Ananya Rao (Nidadavole)', createdAt: daysAgoIso(0, 10) },
    { id: uuid(), branchId: 'tadepalligudem', category: 'Shop rent', title: 'Monthly Studio Rent - Tadepalligudem', amount: 16500, paymentMethod: 'UPI', date: dateStrDaysAgo(5), notes: 'December rent', salaryRecordId: null, createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(5, 10) },
    { id: uuid(), branchId: 'tadepalligudem', category: 'Marketing', title: 'Bridal Instagram Reels Campaign', amount: 2500, paymentMethod: 'Card', date: dateStrDaysAgo(3), notes: 'Local women targeting', salaryRecordId: null, createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(3, 15) },
    { id: uuid(), branchId: 'tadepalligudem', category: 'Internet and software', title: 'Fiber Wi-Fi & POS Cloud', amount: 1200, paymentMethod: 'UPI', date: dateStrDaysAgo(1), notes: 'Monthly broadband', salaryRecordId: null, createdBy: 'Divya Sharma (Tadepalligudem)', createdAt: daysAgoIso(1, 12) },
  ];
  await db.insertMany('expenses', expenses);

  // Inventory
  const inventoryDocs = [
    { id: uuid(), branchId: 'nidadavole', name: 'O3+ Bridal Gold Facial Kit', category: 'Skincare Consumables', sku: 'INV-NID-01', quantity: 14, unit: 'kits', reorderLevel: 5, costPrice: 1250, sellingPrice: 0, supplierName: 'Vijaya Beauty Distributors', supplierPhone: '9848055111', lastRestockedAt: daysAgoIso(3) },
    { id: uuid(), branchId: 'nidadavole', name: 'Rica White Chocolate Wax (800ml)', category: 'Waxing Supplies', sku: 'INV-NID-02', quantity: 4, unit: 'tins', reorderLevel: 6, costPrice: 780, sellingPrice: 0, supplierName: 'Vijaya Beauty Distributors', supplierPhone: '9848055111', lastRestockedAt: daysAgoIso(10) },
    { id: uuid(), branchId: 'nidadavole', name: 'Glow & Go Argan Silk Serum', category: 'Retail Products', sku: 'INV-NID-03', quantity: 18, unit: 'bottles', reorderLevel: 5, costPrice: 420, sellingPrice: 790, supplierName: 'Luxe Care Imports', supplierPhone: '9848066222', lastRestockedAt: daysAgoIso(2) },
    { id: uuid(), branchId: 'tadepalligudem', name: 'MAC HD Studio Foundation Set', category: 'Makeup Kit', sku: 'INV-TPG-01', quantity: 8, unit: 'bottles', reorderLevel: 4, costPrice: 2100, sellingPrice: 0, supplierName: 'Glam Pro Wholesale', supplierPhone: '9848077333', lastRestockedAt: daysAgoIso(4) },
    { id: uuid(), branchId: 'tadepalligudem', name: 'UV Gel Nail Polish Palette (24 Shades)', category: 'Nail Studio', sku: 'INV-TPG-02', quantity: 3, unit: 'sets', reorderLevel: 4, costPrice: 1600, sellingPrice: 0, supplierName: 'Glam Pro Wholesale', supplierPhone: '9848077333', lastRestockedAt: daysAgoIso(9) },
    { id: uuid(), branchId: 'tadepalligudem', name: 'Rosehip & Gold Glow Face Oil', category: 'Retail Products', sku: 'INV-TPG-03', quantity: 12, unit: 'bottles', reorderLevel: 5, costPrice: 600, sellingPrice: 1150, supplierName: 'Luxe Care Imports', supplierPhone: '9848066222', lastRestockedAt: daysAgoIso(1) },
  ];
  await db.insertMany('inventory', inventoryDocs);

  await db.insert('auditLogs', {
    id: uuid(),
    branchId: 'global',
    userId: 'system',
    userName: 'System',
    userRole: 'system',
    action: 'SEED',
    entity: 'system',
    entityId: 'init',
    details: 'Initialized Nidadavole and Tadepalligudem Glow & Go Ladies Studio branches',
    createdAt: new Date().toISOString(),
  });
}
