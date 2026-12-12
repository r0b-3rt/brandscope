import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // „@/…” înseamnă „src/…”, ca importurile să nu depindă de cât de adânc e fișierul
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    // Cererile către /api merg la backend (același origin pentru browser): cookie-ul de sesiune funcționează fără CORS.
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
  },
})
