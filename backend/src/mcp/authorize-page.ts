/** Tela de login/consentimento do conector (HTML simples servido pela API). */

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const STYLE = `
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0e0f11;color:#f2f2f2;font:16px/1.5 system-ui,-apple-system,sans-serif}
main{width:min(380px,92vw);padding:28px;border-radius:16px;background:#17191c;box-shadow:0 8px 30px #0006}
h1{font-size:20px;margin:0 0 8px}p{margin:0 0 20px;color:#b8bcc2}
label{display:block;font-size:14px;margin:12px 0 4px;color:#b8bcc2}
input{box-sizing:border-box;width:100%;padding:12px;border-radius:10px;border:1px solid #2c3035;background:#0e0f11;color:#f2f2f2;font-size:16px}
button{width:100%;margin-top:20px;padding:13px;border:0;border-radius:10px;background:#d4ff3a;color:#0e0f11;font-weight:700;font-size:16px;cursor:pointer}
.error{background:#3a1416;color:#ffb4b4;padding:10px 12px;border-radius:10px;margin-bottom:12px;font-size:14px}
small{display:block;margin-top:16px;color:#7d828a;font-size:13px}`;

function page(title: string, body: string) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
}

export function authorizePage(input: {
  clientName: string;
  params: Record<string, string | undefined>;
  error?: string;
  email?: string;
}) {
  const hidden = Object.entries(input.params)
    .filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => `<input type="hidden" name="${escape(k)}" value="${escape(v!)}">`)
    .join('');
  return page(
    'Conectar ao Loadup',
    `<h1>Conectar ao Loadup</h1>
<p><strong>${escape(input.clientName)}</strong> quer ler seus treinos e histórico e montar ou ajustar treinos na sua conta.</p>
${input.error ? `<div class="error">${escape(input.error)}</div>` : ''}
<form method="post" action="/oauth/authorize">${hidden}
<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required value="${escape(input.email ?? '')}">
<label for="password">Senha</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Entrar e permitir</button></form>
<small>Você pode desconectar quando quiser removendo o conector no Claude.</small>`,
  );
}

export function errorPage(message: string) {
  return page('Loadup', `<h1>Não deu para conectar</h1><p>${escape(message)}</p>`);
}
