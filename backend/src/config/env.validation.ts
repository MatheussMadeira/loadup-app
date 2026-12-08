/**
 * Validação do ambiente no boot (ConfigModule.forRoot({ validate })).
 * Se faltar algo obrigatório, a API não sobe e o log do Render mostra
 * exatamente o que corrigir, em vez de subir com um padrão inseguro.
 */
const MIN_JWT_SECRET_LENGTH = 32;
const KNOWN_INSECURE_SECRETS = new Set(['change_this_secret', 'secret', 'changeme']);

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const problems: string[] = [];
  const str = (key: string) => (typeof config[key] === 'string' ? (config[key] as string).trim() : '');

  const jwtSecret = str('JWT_SECRET');
  if (!jwtSecret) {
    problems.push('JWT_SECRET é obrigatória');
  } else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH || KNOWN_INSECURE_SECRETS.has(jwtSecret)) {
    problems.push(
      `JWT_SECRET precisa de pelo menos ${MIN_JWT_SECRET_LENGTH} caracteres aleatórios ` +
        `(gere com: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")`,
    );
  }

  const mongoUri = str('MONGODB_URI');
  if (!mongoUri) {
    problems.push('MONGODB_URI é obrigatória');
  } else if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    problems.push('MONGODB_URI precisa começar com mongodb:// ou mongodb+srv://');
  }

  const corsOrigins = str('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (!corsOrigins.length) {
    problems.push('CORS_ORIGINS é obrigatória (lista separada por vírgula)');
  } else {
    const invalid = corsOrigins.filter((origin) => !/^https?:\/\//.test(origin));
    if (invalid.length) {
      problems.push(`CORS_ORIGINS tem origens sem http(s)://: ${invalid.join(', ')}`);
    }
  }

  if (problems.length) {
    throw new Error(`Ambiente inválido:\n- ${problems.join('\n- ')}`);
  }
  return config;
}
