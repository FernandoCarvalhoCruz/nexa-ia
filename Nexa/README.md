# Nexa

Dashboard pessoal (React + Vite).

```powershell
npm install
npm run dev
```

## Estrutura

- `src/App.jsx` — layout (sidebar, topo, barra "Ask Nexa") e troca de páginas
- `src/pages/` — Dashboard, Investments, Development, Calendar e páginas "em breve"
- `src/components/NewsCarousel.jsx` — carrossel de notícias (Brasil, Bitcoin, Global)
- `src/hooks/` — relógio/saudação, skills, Google Agenda e notícias
- `src/data/investments.js` — dados de exemplo dos gráficos (vão vir do banco de dados)

## Notícias de mercado

As notícias vêm do RSS do Google News, através do proxy `/api/news` definido em
`vite.config.js`. Funciona no `npm run dev` e no `npm run preview`. Quando o
backend existir, ele assume esse proxy.

## Google Agenda

O card **Next** e a página **Calendar** leem os eventos da sua agenda principal
(somente leitura). Para ativar:

1. Acesse <https://console.cloud.google.com/> e crie um projeto (ex.: "Nexa").
2. Em **APIs e serviços → Biblioteca**, ative a **Google Calendar API**.
3. Em **Tela de permissão OAuth**, escolha **Externo**, preencha o nome do app
   e adicione seu e-mail em **Usuários de teste**.
4. Em **Credenciais → Criar credenciais → ID do cliente OAuth**, tipo
   **Aplicativo da Web**. Em **Origens JavaScript autorizadas**, adicione
   `http://localhost:5173` (e a porta que você usar).
5. No Nexa, clique em **Connect Google Calendar**, cole o ID do cliente na
   janela que abrir e clique em **Salvar e conectar** (fica salvo no navegador).

   Alternativa: crie `.env.local` na raiz do projeto com
   `VITE_GOOGLE_CLIENT_ID=seu-id.apps.googleusercontent.com` e reinicie o
   `npm run dev` (o `.env.local` tem prioridade).

Use o `.env.example` como modelo (`VITE_GOOGLE_CLIENT_ID`,
`VITE_INVESTMENT_SHEET_ID`, `VITE_USER_NAME`). No Cloudflare Pages, cadastre as
mesmas variáveis em **Settings → Environment variables** antes do build.

O `.env.local` já está no `.gitignore`. O login fica salvo só durante a sessão
do navegador (cerca de 1 hora); depois disso é só conectar de novo.

## Privacidade

Variáveis `VITE_` são incorporadas ao JavaScript do build e podem ser vistas
por visitantes. Nunca coloque senhas, tokens ou Client Secrets nessas variáveis.
Deixe `VITE_USER_NAME` vazio para usar a saudação genérica.

Mantenha o compartilhamento da planilha como **Restrito**. O ID da planilha
não é uma senha: a proteção depende das permissões definidas no Google Drive.

Os investimentos sincronizados ficam apenas em memória e são apagados ao
desconectar ou quando o app detecta a expiração do login. Caches persistentes
de versões anteriores são removidos ao carregar o módulo de investimentos.

O build local também carrega `.env.local`. Não compartilhe `dist/` contendo
valores pessoais. O envio ao GitHub não exige publicação na Cloudflare.
