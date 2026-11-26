// /api/adzuna/<país>/search/<página>?... → api.adzuna.com (só com login,
// o _middleware.js garante isso antes de chegar aqui).
//
// Proteções:
// • SSRF: o destino é fixo (api.adzuna.com); o usuário só escolhe país e
//   página, validados por lista/regex — não dá para apontar para outro host.
// • A chave (ADZUNA_APP_ID/ADZUNA_APP_KEY) é segredo do Cloudflare e é
//   adicionada aqui; nunca vai para o navegador e não aparece em erros.
// • Só parâmetros conhecidos passam, com tamanho e formato validados.

const COUNTRIES = new Set(['au', 'nz', 'br', 'gb', 'us', 'ca'])
const TEXT = /^[\p{L}\p{N} .,'&+#/()-]{0,100}$/u

const PARAMS = {
  results_per_page: (v) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 50,
  sort_by: (v) => ['date', 'relevance', 'salary'].includes(v),
  max_days_old: (v) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 30,
  'content-type': (v) => v === 'application/json',
  what: (v) => TEXT.test(v),
  what_or: (v) => TEXT.test(v),
  where: (v) => TEXT.test(v),
  category: (v) => /^[a-z-]{1,40}$/.test(v)
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  })
}

export async function onRequestGet({ request, env, params }) {
  const path = Array.isArray(params.path) ? params.path : []
  if (path.length !== 3 || !COUNTRIES.has(path[0]) || path[1] !== 'search' || !/^[1-9]\d{0,2}$/.test(path[2])) {
    return json(400, { error: 'bad_request' })
  }
  // Valida TUDO antes de qualquer outra coisa
  const incoming = new URL(request.url).searchParams
  const out = new URLSearchParams()
  for (const [k, v] of incoming) {
    const check = PARAMS[k]
    if (!check || !check(v) || out.has(k)) return json(400, { error: 'bad_request' })
    out.set(k, v)
  }
  if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) return json(503, { error: 'not_configured' })
  out.set('app_id', env.ADZUNA_APP_ID)
  out.set('app_key', env.ADZUNA_APP_KEY)

  const upstream = `https://api.adzuna.com/v1/api/jobs/${path[0]}/search/${path[2]}?${out}`
  let r
  try {
    // 'manual': redirecionamento vira 3xx (= erro abaixo), nunca é seguido
    r = await fetch(upstream, { headers: { Accept: 'application/json' }, redirect: 'manual' })
  } catch (e) {
    console.error(JSON.stringify({ event: 'adzuna_fetch_failed', error: String(e?.message || e).slice(0, 200) }))
    return json(502, { error: 'upstream_unavailable' })
  }
  // Erros do Adzuna podem repetir o app_id na mensagem: não repassa o corpo
  if (r.status === 401 || r.status === 403) return json(502, { error: 'upstream_refused' })
  if (!r.ok) return json(502, { error: 'upstream_error' })

  const data = await r.json().catch(() => null)
  if (!data || !Array.isArray(data.results)) return json(502, { error: 'upstream_error' })
  // Só os campos que o app usa
  return json(200, {
    count: Number(data.count) || 0,
    results: data.results.map((j) => ({
      id: j.id,
      title: j.title,
      description: String(j.description || '').slice(0, 600),
      company: { display_name: j.company?.display_name },
      location: { display_name: j.location?.display_name },
      category: { label: j.category?.label },
      salary_min: j.salary_min,
      salary_max: j.salary_max,
      salary_is_predicted: j.salary_is_predicted,
      contract_time: j.contract_time,
      created: j.created,
      redirect_url: /^https:\/\/[\w.-]*adzuna\.[\w.]+\//.test(j.redirect_url || '') ? j.redirect_url : null
    }))
  })
}
