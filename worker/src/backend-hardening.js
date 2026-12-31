// Shim kompatibilitas monorepo tahap 2: implementasi fisik pindah ke packages/shared/src/backend-hardening.js.
// Path lama dipertahankan agar import lama dan deploy Cloudflare tidak berubah.
export * from '../../packages/shared/src/backend-hardening.js';
