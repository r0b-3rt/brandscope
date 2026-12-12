import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Cererile către /api merg la backend (același origin pentru browser): cookie-ul de sesiune funcționează fără CORS.
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
  },
})
