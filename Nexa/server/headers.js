// Cabeçalhos de segurança aplicados a TODAS as respostas.

// Só os sites que o app realmente usa podem ser acessados pelo navegador.
const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https:",
  'connect-src ' +
    [
      "'self'",
      'https://accounts.google.com',
      'https://oauth2.googleapis.com',
      'https://www.googleapis.com',
      'https://gmail.googleapis.com',
      'https://sheets.googleapis.com',
      'https://docs.google.com',
      'https://api.coingecko.com',
      'https://api.frankfurter.dev',
      'https://remotive.com',
      'https://bible-api.com'
    ].join(' '),
  'frame-src https://accounts.google.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests'
].join('; ')

// Página de login: nada externo, só o script/estilo com o nonce desta resposta
const loginCsp = (nonce) =>
  [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    // Fonte Poppins do Google Fonts (como na página de login original)
    `style-src 'nonce-${nonce}' https://fonts.googleapis.com`,
    'font-src https://fonts.gstatic.com',
    "img-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join('; ')

const COMMON = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  // O login do Google abre um pop-up que precisa conversar com a página
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow'
}

export function secure(response, { nonce = null, cache = 'no-store' } = {}) {
  const res = new Response(response.body, response)
  for (const [k, v] of Object.entries(COMMON)) res.headers.set(k, v)
  res.headers.set('Content-Security-Policy', nonce ? loginCsp(nonce) : APP_CSP)
  res.headers.set('Cache-Control', cache)
  // CORS: nunca liberar para outros sites
  for (const h of [
    'Access-Control-Allow-Origin',
    'Access-Control-Allow-Credentials',
    'Access-Control-Allow-Headers',
    'Access-Control-Allow-Methods',
    'X-Powered-By'
  ])
    res.headers.delete(h)
  return res
}
