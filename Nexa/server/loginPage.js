// Página de login (HTML gerado no servidor). Sem dados do usuário na página:
// as mensagens são fixas, então não há como injetar HTML/JS (XSS).
// O script e o CSS usam um "nonce" sorteado a cada resposta (exigido pelo CSP).

const MESSAGES = {
  invalid: 'Invalid username or password.',
  locked: 'Too many attempts. Try again later.',
  error: 'Something went wrong. Try again.',
  expired: 'Your session ended. Please sign in again.',
  bye: 'You have signed out.'
}

export function loginPage({ nonce, message = '' }) {
  const msg = MESSAGES[message] || ''
  const isInfo = message === 'bye' || message === 'expired'
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Nexa · Sign in</title>
<style nonce="${nonce}">
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
    background: #0b0d14; color: #f3f4f8; font-family: Inter, -apple-system, 'Segoe UI', sans-serif; }
  .card { width: 100%; max-width: 380px; background: #12141f; border: 1px solid #232636;
    border-radius: 18px; padding: 32px 28px; }
  .logo { display: flex; align-items: center; gap: 10px; font-size: 22px; font-weight: 700; margin-bottom: 6px; }
  .mark { width: 28px; height: 28px; border-radius: 8px; background: linear-gradient(135deg, #5b5bf0, #8b5cf6); }
  p.sub { color: #8890a4; font-size: 14px; margin: 0 0 24px; }
  label { display: block; font-size: 13px; color: #aeb3c4; margin: 14px 0 6px; }
  input { width: 100%; padding: 11px 13px; border-radius: 10px; border: 1px solid #2a2d3d;
    background: #0d0f18; color: #f3f4f8; font: inherit; font-size: 15px; outline: none; }
  input:focus { border-color: #4f7dff; }
  input[aria-invalid="true"] { border-color: #ff5c72; }
  button { width: 100%; margin-top: 22px; padding: 12px; border: 0; border-radius: 10px; cursor: pointer;
    font: inherit; font-weight: 600; color: #fff; background: linear-gradient(135deg, #5b5bf0, #8b5cf6); }
  button[disabled] { opacity: .6; cursor: progress; }
  .msg { font-size: 13.5px; padding: 10px 12px; border-radius: 10px; margin-bottom: 4px; }
  .msg.err { background: rgba(255, 92, 114, .12); color: #ff8a9a; }
  .msg.info { background: rgba(79, 125, 255, .12); color: #9fb7ff; }
  .hint { color: #ff8a9a; font-size: 12.5px; min-height: 18px; margin-top: 6px; }
</style>
</head>
<body>
<main class="card">
  <div class="logo"><span class="mark" aria-hidden="true"></span>Nexa</div>
  <p class="sub">Sign in to your dashboard</p>
  ${msg ? `<div class="msg ${isInfo ? 'info' : 'err'}" role="alert">${msg}</div>` : ''}
  <form method="post" action="/login" id="f" novalidate autocomplete="on">
    <label for="u">Username</label>
    <input id="u" name="username" type="text" autocomplete="username" required
      maxlength="64" pattern="[A-Za-z0-9._@\\-]{1,64}" autocapitalize="none" spellcheck="false" autofocus>
    <label for="p">Password</label>
    <input id="p" name="password" type="password" autocomplete="current-password" required maxlength="256">
    <div class="hint" id="hint" aria-live="polite"></div>
    <button type="submit" id="b">Sign in</button>
  </form>
</main>
<script nonce="${nonce}">
  // Validação no navegador (só conforto — o servidor valida tudo de novo)
  // e bloqueio do botão durante o envio (evita envio duplo).
  (function () {
    var f = document.getElementById('f'), u = document.getElementById('u'),
        p = document.getElementById('p'), b = document.getElementById('b'),
        hint = document.getElementById('hint'), sending = false;
    f.addEventListener('submit', function (e) {
      if (sending) { e.preventDefault(); return; }
      var user = u.value.trim(), problem = '';
      u.setAttribute('aria-invalid', 'false'); p.setAttribute('aria-invalid', 'false');
      if (!/^[A-Za-z0-9._@-]{1,64}$/.test(user)) { problem = 'Enter a valid username.'; u.setAttribute('aria-invalid', 'true'); }
      else if (!p.value || p.value.length > 256) { problem = 'Enter your password.'; p.setAttribute('aria-invalid', 'true'); }
      if (problem) { e.preventDefault(); hint.textContent = problem; return; }
      u.value = user; hint.textContent = '';
      sending = true; b.disabled = true; b.textContent = 'Signing in…';
    });
  })();
</script>
</body>
</html>`
}
