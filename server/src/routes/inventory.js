import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../config/db.js';
import { requireAuth, requireSuperAdmin, resolveBranchScope, ensureBranchAccess, logAudit } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const branchId = resolveBranchScope(req, { allowAll: true });
    const filter = branchId === 'all' ? {} : { branchId };
    const items = await db.find('inventory', filter);
    return res.json(items);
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
    const { name, category, sku, quantity, unit, reorderLevel, costPrice, sellingPrice, supplierName, supplierPhone, logExpense } = req.body;
    if (!name) return res.status(400).json({ error: 'Product name is required' });

    const qty = Number(quantity || 0);
    const cost = Number(costPrice || 0);
    const doc = await db.insert('inventory', {
      id: uuid(),
      branchId,
      name: name.trim(),
      category: category || 'Skincare Consumables',
      sku: sku || `SKU-${Date.now().toString().slice(-4)}`,
      quantity: qty,
      unit: unit || 'units',
      reorderLevel: Number(reorderLevel || 5),
      costPrice: cost,
      sellingPrice: Number(sellingPrice || 0),
      supplierName: supplierName || '',
      supplierPhone: supplierPhone || '',
      lastRestockedAt: new Date().toISOString(),
    });

    if (logExpense && qty * cost > 0) {
      await db.insert('expenses', {
        id: uuid(),
        branchId,
        category: 'Products and materials',
        title: `Stock Purchase: ${doc.name} (${qty} ${doc.unit})`,
        amount: Math.round(qty * cost),
        paymentMethod: 'UPI',
        date: new Date().toISOString().slice(0, 10),
        notes: doc.supplierName ? `Supplier: ${doc.supplierName}` : '',
        salaryRecordId: null,
        createdBy: req.user.name,
        createdAt: new Date().toISOString(),
      });
    }

    await logAudit({
      req,
      branchId,
      action: 'CREATE_INVENTORY',
      entity: 'inventory',
      entityId: doc.id,
      details: `Added inventory ${doc.name} (${qty} ${doc.unit})`,
    });
    return res.status(201).json(doc);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/:id/restock', requireAuth, async (req, res) => {
  try {
    const item = await db.findOne('inventory', { id: req.params.id });
    if (!item) return res.status(404).json({ error: 'Inventory item not found' });
    if (!ensureBranchAccess(req, item.branchId)) {
      return res.status(403).json({ error: 'Unauthorized branch access' });
    }
    const addQty = Number(req.body.quantity || 0);
    const unitCost = Number(req.body.costPrice ?? item.costPrice ?? 0);
    const logExpense = Boolean(req.body.logExpense);
    if (addQty <= 0) return res.status(400).json({ error: 'Restock quantity must be positive' });

    const updated = await db.updateOne('inventory', { id: item.id }, {
      quantity: Number(item.quantity || 0) + addQty,
      costPrice: unitCost,
      lastRestockedAt: new Date().toISOString(),
    });

    if (logExpense && addQty * unitCost > 0) {
      await db.insert('expenses', {
        id: uuid(),
        branchId: item.branchId,
        category: 'Products and materials',
        title: `Restock: ${item.name} (+${addQty} ${item.unit})`,
        amount: Math.round(addQty * unitCost),
        paymentMethod: req.body.paymentMethod || 'Cash',
        date: new Date().toISOString().slice(0, 10),
        notes: item.supplierName ? `Supplier: ${item.supplierName}` : '',
        salaryRecordId: null,
        createdBy: req.user.name,
        createdAt: new Date().toISOString(),
      });
    }
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Branch-to-Branch Stock Transfer (Nidadavole <-> Tadepalligudem)
router.post('/transfer', requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { itemId, toBranchId, quantity } = req.body;
    const qty = Number(quantity || 0);
    if (!itemId || !toBranchId || qty <= 0) {
      return res.status(400).json({ error: 'Item, target branch, and positive quantity are required' });
    }
    const source = await db.findOne('inventory', { id: itemId });
    if (!source) return res.status(404).json({ error: 'Source stock item not found' });
    if (source.branchId === toBranchId) {
      return res.status(400).json({ error: 'Destination branch must differ from source branch' });
    }
    if (Number(source.quantity || 0) < qty) {
      return res.status(400).json({ error: `Insufficient stock (only ${source.quantity} ${source.unit} available)` });
    }

    await db.updateOne('inventory', { id: source.id }, {
      quantity: Number(source.quantity) - qty,
    });

    const targetBranchItems = await db.find('inventory', { branchId: toBranchId });
    const existingTarget = targetBranchItems.find(
      (i) => i.name.toLowerCase() === source.name.toLowerCase()
    );
    let targetItem;
    if (existingTarget) {
      targetItem = await db.updateOne('inventory', { id: existingTarget.id }, {
        quantity: Number(existingTarget.quantity || 0) + qty,
        lastRestockedAt: new Date().toISOString(),
      });
    } else {
      targetItem = await db.insert('inventory', {
        id: uuid(),
        branchId: toBranchId,
        name: source.name,
        category: source.category,
        sku: `${source.sku}-TRF`,
        quantity: qty,
        unit: source.unit,
        reorderLevel: source.reorderLevel,
        costPrice: source.costPrice,
        sellingPrice: source.sellingPrice,
        supplierName: source.supplierName,
        supplierPhone: source.supplierPhone,
        lastRestockedAt: new Date().toISOString(),
      });
    }

    await logAudit({
      req,
      branchId: toBranchId,
      action: 'STOCK_TRANSFER',
      entity: 'inventory',
      entityId: source.id,
      details: `Transferred ${qty} ${source.unit} of ${source.name} from ${source.branchId} to ${toBranchId}`,
    });

    return res.json({ transferred: qty, fromBranch: source.branchId, toBranch: toBranchId, targetItem });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
