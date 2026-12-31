// Shim kompatibilitas monorepo tahap 2: implementasi fisik pindah ke apps/api/src/pinterest-affiliate.js.
// Path lama dipertahankan agar import lama dan deploy Cloudflare tidak berubah.
export * from '../../apps/api/src/pinterest-affiliate.js';
