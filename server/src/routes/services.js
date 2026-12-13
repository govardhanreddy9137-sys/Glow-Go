import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../config/db.js';
import { requireAuth, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/glowandgo-uploads'
  : path.resolve(__dirname, '../../uploads');

const router = Router();

router.post('/upload', requireAuth, async (req, res) => {
  try {
    const { dataUrl, filename } = req.body;
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid image dataUrl is required' });
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: 'Unsupported image format. Use PNG, JPG, or WEBP.' });
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    const safeName = (filename || 'service').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'service';
    const outName = `${safeName}-${uuid().slice(0, 8)}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, outName), buffer);
    return res.status(201).json({ url: `/uploads/${outName}` });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    let services = await db.find('services', filter);
    const { category, search, activeOnly } = req.query;
    if (activeOnly === 'true') {
      services = services.filter((s) => s.isActive !== false);
    }
    if (category && category !== 'All') {
      services = services.filter((s) => s.category === category);
    }
    if (search) {
      const q = search.toLowerCase();
      services = services.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q)
      );
    }
    return res.json(services);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: false });
    if (!ensureBranchAccess(req, branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const { name, category, itemType, price, durationMins, taxRate, description, image } = req.body;
    if (!name || price === undefined || Number(price) < 0) {
      return res.status(400).json({ error: 'Valid service/product name and price are required' });
    }
    const doc = await db.insert('services', {
      id: uuid(),
      branchId,
      name: name.trim(),
      category: category || 'Hair Services',
      itemType: itemType === 'product' ? 'product' : 'service',
      price: Number(price),
      durationMins: Number(durationMins || 30),
      taxRate: Number(taxRate || 0),
      description: description || '',
      image: image || '',
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    await logAudit({
      req,
      branchId,
      action: 'CREATE',
      entity: 'service',
      entityId: doc.id,
      details: `Added ${doc.name} (₹${doc.price})`,
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('services', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Service not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const allowed = ['name', 'category', 'itemType', 'price', 'durationMins', 'taxRate', 'description', 'image', 'isActive'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = ['price', 'durationMins', 'taxRate'].includes(key)
          ? Number(req.body[key])
          : req.body[key];
      }
    }
    const updated = await db.updateOne('services', { id: req.params.id }, updates);
    await logAudit({
      req,
      branchId: existing.branchId,
      action: 'UPDATE',
      entity: 'service',
      entityId: existing.id,
      details: `Updated ${updated.name} (₹${updated.price})`,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findOne('services', { id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Service not found' });
    if (!ensureBranchAccess(req, existing.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    await db.deleteOne('services', { id: req.params.id });
    await logAudit({
      req,
      branchId: existing.branchId,
      action: 'DELETE',
      entity: 'service',
      entityId: existing.id,
      details: `Deleted ${existing.name}`,
    });
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
