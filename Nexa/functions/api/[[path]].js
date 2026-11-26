// Qualquer /api/... que não exista → 404 em JSON (em vez do HTML do app).
// As rotas reais (/api/news, /api/adzuna/...) são mais específicas e têm prioridade.
export function onRequest() {
  return new Response(JSON.stringify({ error: 'not_found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  })
}
