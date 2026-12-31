// Shim kompatibilitas monorepo tahap 2: implementasi fisik pindah ke packages/ui/src/ui-system.js.
// Path lama dipertahankan agar import lama dan deploy Cloudflare tidak berubah.
export * from '../../packages/ui/src/ui-system.js';
