// Shim kompatibilitas monorepo tahap 3: implementasi fisik pindah ke apps/api/src/links.js.
// Path lama dipertahankan agar import lama dan deploy Cloudflare tidak berubah.
export * from '../../apps/api/src/links.js';
