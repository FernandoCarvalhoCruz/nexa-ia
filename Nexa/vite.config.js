import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Proxies do servidor de desenvolvimento (o navegador não pode chamar esses
// sites direto por causa de CORS). Funcionam no `npm run dev` e no
// `npm run preview`. Em produção, o backend que vamos criar assume esse papel.
//
// /api/news   -> Google News RSS
// /api/adzuna -> API de vagas do Adzuna. A chave fica em .env.local
//                (ADZUNA_APP_ID / ADZUNA_APP_KEY, sem o prefixo VITE_) e é
//                adicionada aqui no servidor — nunca vai para o navegador.
function proxies(env) {
  return {
    '/api/news': {
      target: 'https://news.google.com',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api\/news/, '/rss/search')
    },
    '/api/adzuna': {
      target: 'https://api.adzuna.com',
      changeOrigin: true,
      rewrite: (path) => {
        const url = new URL(path.replace(/^\/api\/adzuna/, '/v1/api/jobs'), 'http://x')
        url.searchParams.set('app_id', env.ADZUNA_APP_ID || '')
        url.searchParams.set('app_key', env.ADZUNA_APP_KEY || '')
        return url.pathname + url.search
      }
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'ADZUNA_')
  const proxy = proxies(env)
  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    define: {
      // Só diz ao app SE a chave existe (não o valor)
      __ADZUNA_CONFIGURED__: JSON.stringify(Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY))
    }
  }
})
