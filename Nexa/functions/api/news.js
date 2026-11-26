// /api/news?q=...&hl=...&gl=...&ceid=... → RSS do Google News (só com login).
// Destino fixo (news.google.com/rss/search) — sem SSRF. Parâmetros validados.

const PARAMS = {
  q: (v) => v.length >= 1 && v.length <= 200 && !/[<>\r\n]/.test(v),
  hl: (v) => /^[a-z]{2}(-[A-Z]{2})?$/.test(v),
  gl: (v) => /^[A-Z]{2}$/.test(v),
  ceid: (v) => /^[A-Z]{2}:[a-z]{2}(-\d{3}|-[A-Z]{2})?$/.test(v)
}

export async function onRequestGet({ request }) {
  const incoming = new URL(request.url).searchParams
  const out = new URLSearchParams()
  for (const [k, v] of incoming) {
    if (!PARAMS[k] || !PARAMS[k](v) || out.has(k)) {
      return new Response('Bad Request', { status: 400 })
    }
    out.set(k, v)
  }
  if (!out.has('q')) return new Response('Bad Request', { status: 400 })

  let r
  try {
    r = await fetch(`https://news.google.com/rss/search?${out}`, {
      // 'manual': um redirecionamento vira resposta 3xx (tratada como erro
      // abaixo) em vez de ser seguido para outro site — sem SSRF via redirect
      redirect: 'manual',
      cf: { cacheTtl: 600, cacheEverything: true }
    })
  } catch (e) {
    console.error(JSON.stringify({ event: 'news_fetch_failed', error: String(e?.message || e).slice(0, 200) }))
    return new Response('Bad Gateway', { status: 502 })
  }
  if (!r.ok) {
    console.error(JSON.stringify({ event: 'news_upstream_status', status: r.status }))
    return new Response('Bad Gateway', { status: 502 })
  }
  const body = await r.text()
  return new Response(body.slice(0, 500000), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
  })
}
