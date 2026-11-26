// Filtro "Junior · Tech & Data": o Job Radar mostra só vagas de tecnologia ou
// dados, de nível júnior/estágio. Funciona pelo título da vaga (PT e EN).

function plain(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

// Palavras longas: basta começar com elas ("develop" pega developer/development)
const TECH_PREFIX =
  /\b(develop|desenvolv|software|programm|programador|web|front.?end|back.?end|full.?stack|devops|cloud|data|dados|python|java|react|node\.?js|tecnologia|technolog|help.?desk|service.?desk|desktop support|it support|technical support|suporte tecnico|suporte de ti|network|redes|cyber|information security|seguranca da informacao|machine.?learning|systems? (admin|analyst|engineer)|sistemas|infraestrutura|infrastructure|database|automation|automacao|salesforce|power.?bi|tableau|analytics|security engineer|(platform|site reliability|test|qa|support) engineer)/
// Siglas curtas: precisam ser a palavra inteira ("it" não pode pegar "item")
const TECH_WORD = /\b(it|ti|ai|ml|ia|bi|qa|ui|ux|sql|sap|erp|crm|ios|php|\.net|c#|tech)\b/

const TECH = { test: (s) => TECH_PREFIX.test(s) || TECH_WORD.test(s) }

const SENIOR =
  /\b(senior|sr|snr|lead|leader|principal|principle|staff|manager|gerente|head|director|diretor|architect|arquitet|chief|vp|ii|iii|iv|level [2-9]|mid.?level|intermediate|experienced|pleno|especialista)\b/

const JUNIOR = /\b(junior|jr|graduate|grad|entry|trainee|intern|internship|estagi|estagio|apprentice|aprendiz|assistant|associate|level 1|first)/

// Palavras pedidas ao Adzuna (qualquer uma delas)
export const JUNIOR_QUERY = 'junior graduate entry trainee intern internship'

export function isFocusMatch(job) {
  const title = plain(job.title)
  // O título precisa ser de tecnologia/dados (a categoria "IT Jobs" do Adzuna
  // inclui vagas como "Supply Chain Analyst", então não basta)
  return TECH.test(title) && !SENIOR.test(title)
}

// Júnior explícito no título — usado para ordenar primeiro
export function isExplicitJunior(job) {
  return JUNIOR.test(plain(job.title))
}
