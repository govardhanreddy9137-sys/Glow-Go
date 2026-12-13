import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { Models } from '../models/schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.VERCEL
  ? '/tmp/glowandgo-data'
  : path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'glowandgo-db.json');

const COLLECTIONS = [
  'branches',
  'users',
  'services',
  'customers',
  'bills',
  'expenses',
  'staff',
  'appointments',
  'attendance',
  'salaries',
  'inventory',
  'dailyClosings',
  'auditLogs',
  'settings',
  'vouchers',
];

let useMongo = false;
let memoryDb = null;

function createEmptyDb() {
  const obj = {};
  for (const col of COLLECTIONS) obj[col] = [];
  return obj;
}

function loadJsonDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const empty = createEmptyDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    memoryDb = empty;
    return memoryDb;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8').replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw || '{}');
  for (const col of COLLECTIONS) {
    if (!Array.isArray(parsed[col])) parsed[col] = [];
  }
  memoryDb = parsed;
  return memoryDb;
}

function saveJsonDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const json = JSON.stringify(memoryDb, null, 2);
  const tmpFile = `${DB_FILE}.tmp`;
  try {
    fs.writeFileSync(tmpFile, json, 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES') {
      fs.writeFileSync(DB_FILE, json, 'utf8');
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {}
    } else {
      throw err;
    }
  }
}

export async function initDatabase() {
  const uri = process.env.MONGODB_URI;
  if (uri && uri.trim()) {
    try {
      await mongoose.connect(uri.trim(), { serverSelectionTimeoutMS: 3000 });
      useMongo = true;
      console.log('[DB] Connected to MongoDB via Mongoose');
      return { mode: 'mongodb' };
    } catch (err) {
      console.warn('[DB] MongoDB unavailable, falling back to persistent local JSON store:', err.message);
    }
  }
  useMongo = false;
  loadJsonDb();
  console.log(`[DB] Using persistent local store at ${DB_FILE}`);
  return { mode: 'json' };
}

export function getDbMode() {
  return useMongo ? 'mongodb' : 'json';
}

function matchesFilter(doc, filter = {}) {
  for (const [key, val] of Object.entries(filter)) {
    if (val === undefined) continue;
    if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
      if ('$in' in val && !val.$in.includes(doc[key])) return false;
      continue;
    }
    if (doc[key] !== val) return false;
  }
  return true;
}

export const db = {
  async find(collection, filter = {}, sortFn = null) {
    if (useMongo) {
      const docs = await Models[collection].find(filter).lean();
      return sortFn ? docs.sort(sortFn) : docs;
    }
    const items = (memoryDb[collection] || []).filter((d) => matchesFilter(d, filter));
    const cloned = items.map((d) => structuredClone(d));
    return sortFn ? cloned.sort(sortFn) : cloned;
  },

  async findOne(collection, filter = {}) {
    if (useMongo) {
      return await Models[collection].findOne(filter).lean();
    }
    const found = (memoryDb[collection] || []).find((d) => matchesFilter(d, filter));
    return found ? structuredClone(found) : null;
  },

  async insert(collection, doc) {
    if (useMongo) {
      const created = await Models[collection].create(doc);
      return created.toObject();
    }
    const copy = structuredClone(doc);
    memoryDb[collection].push(copy);
    saveJsonDb();
    return structuredClone(copy);
  },

  async insertMany(collection, docs) {
    if (!docs.length) return [];
    if (useMongo) {
      const created = await Models[collection].insertMany(docs);
      return created.map((d) => d.toObject());
    }
    const copies = docs.map((d) => structuredClone(d));
    memoryDb[collection].push(...copies);
    saveJsonDb();
    return copies.map((d) => structuredClone(d));
  },

  async updateOne(collection, filter, updates) {
    if (useMongo) {
      return await Models[collection].findOneAndUpdate(filter, { $set: updates }, { new: true }).lean();
    }
    const idx = (memoryDb[collection] || []).findIndex((d) => matchesFilter(d, filter));
    if (idx === -1) return null;
    memoryDb[collection][idx] = { ...memoryDb[collection][idx], ...structuredClone(updates) };
    saveJsonDb();
    return structuredClone(memoryDb[collection][idx]);
  },

  async deleteOne(collection, filter) {
    if (useMongo) {
      const res = await Models[collection].deleteOne(filter);
      return res.deletedCount > 0;
    }
    const idx = (memoryDb[collection] || []).findIndex((d) => matchesFilter(d, filter));
    if (idx === -1) return false;
    memoryDb[collection].splice(idx, 1);
    saveJsonDb();
    return true;
  },

  async count(collection, filter = {}) {
    if (useMongo) {
      return await Models[collection].countDocuments(filter);
    }
    return (memoryDb[collection] || []).filter((d) => matchesFilter(d, filter)).length;
  },

  async exportAll() {
    if (useMongo) {
      const out = {};
      for (const col of COLLECTIONS) {
        out[col] = await Models[col].find({}).lean();
      }
      return out;
    }
    return structuredClone(memoryDb);
  },
};
