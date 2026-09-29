import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
      }
    }
  },
  build: {
    // Was 10000 (10MB) — raised specifically to silence the warning on one
    // ~9.6MB bundle rather than fix it (issue #123). Route-based code-splitting
    // (see App.jsx's React.lazy routes) now keeps every route's own chunk well
    // under 700kB; the one legitimately large chunk left is country-state-city's
    // bundled city data (~8.6MB), pulled in only by Checkout/AccountSettings,
    // never on first paint — a real third-party cost worth a warning, not one
    // to hide again.
    chunkSizeWarningLimit: 700,
  }
})
