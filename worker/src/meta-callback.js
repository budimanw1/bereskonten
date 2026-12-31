// Shim kompatibilitas monorepo tahap 2: implementasi fisik pindah ke apps/web/src/meta-callback.js.
// Path lama dipertahankan agar import lama dan deploy Cloudflare tidak berubah.
export * from '../../apps/web/src/meta-callback.js';
