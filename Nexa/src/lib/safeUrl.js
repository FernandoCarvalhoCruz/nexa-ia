// Só deixa abrir links http(s). Bloqueia "javascript:", "data:" etc. que
// poderiam vir de um feed, e-mail ou API alterada (XSS por link).
export function safeUrl(url) {
  try {
    const u = new URL(String(url || ''), window.location.origin)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null
  } catch {
    return null
  }
}
