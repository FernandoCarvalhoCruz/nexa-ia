import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api/news -> Google News RSS (o navegador não pode buscar direto por causa de CORS).
// Isso funciona no `npm run dev` e no `npm run preview`. Em produção, o backend
// que vamos criar para o banco de dados vai assumir esse papel.
const newsProxy = {
  '/api/news': {
    target: 'https://news.google.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/news/, '/rss/search')
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: newsProxy },
  preview: { proxy: newsProxy }
})
