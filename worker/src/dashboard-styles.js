// Shim kompatibilitas monorepo tahap 2: implementasi fisik pindah ke packages/ui/src/dashboard-styles.js.
// Path lama dipertahankan agar import lama dan deploy Cloudflare tidak berubah.
export * from '../../packages/ui/src/dashboard-styles.js';
