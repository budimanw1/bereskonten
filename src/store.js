import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export class Store {
  constructor(file) {
    this.file = file;
    this.data = { destinations: [], posts: [], deliveries: [], idempotency: {} };
    if (file && existsSync(file)) {
      try { this.data = { ...this.data, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch { /* mulai kosong bila rusak */ }
    }
  }
  save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.file);
  }
  insert(collection, row) {
    const now = new Date().toISOString();
    const record = { id: randomUUID(), created_at: now, updated_at: now, ...row };
    this.data[collection].push(record);
    this.save();
    return record;
  }
  get(collection, id) { return this.data[collection].find((r) => r.id === id) || null; }
  list(collection, filter = () => true) { return this.data[collection].filter(filter); }
  update(collection, id, patch) {
    const record = this.get(collection, id);
    if (!record) return null;
    Object.assign(record, patch, { updated_at: new Date().toISOString() });
    this.save();
    return record;
  }
  remove(collection, id) {
    const before = this.data[collection].length;
    this.data[collection] = this.data[collection].filter((r) => r.id !== id);
    if (this.data[collection].length !== before) { this.save(); return true; }
    return false;
  }
}
