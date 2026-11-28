require('dotenv').config();

const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];

function load() {
  const env = process.env;
  if (env.NODE_ENV !== 'test') {
    const missing = required.filter((k) => !env[k]);
    if (missing.length) {
      throw new Error(`Faltan variables de entorno obligatorias: ${missing.join(', ')}`);
    }
  }
  return {
    nodeEnv: env.NODE_ENV || 'development',
    isProd: env.NODE_ENV === 'production',
    port: Number(env.PORT) || 3000,
    mongoUri: env.MONGODB_URI,
    frontendUrl: (env.FRONTEND_URL || 'http://localhost:3001').replace(/\/$/, ''),
    apiPublicUrl: (env.API_PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
    corsOrigins: (env.CORS_ORIGINS || env.FRONTEND_URL || 'http://localhost:3001').split(',').map((s) => s.trim()),
    jwt: {
      accessSecret: env.JWT_ACCESS_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      accessTtl: env.JWT_ACCESS_TTL || '15m',
      refreshTtlDays: Number(env.JWT_REFRESH_TTL_DAYS) || 7,
    },
    cookie: {
      sameSite: env.COOKIE_SAMESITE || (env.NODE_ENV === 'production' ? 'none' : 'lax'),
      secure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
    },
    google: { clientId: env.GOOGLE_CLIENT_ID },
    aws: {
      region: env.AWS_REGION || 'us-east-1',
      bucket: env.S3_BUCKET,
      // Las llaves (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY) las lee el SDK de AWS directamente del entorno.
    },
    email: {
      provider: env.EMAIL_PROVIDER || (env.RESEND_API_KEY ? 'resend' : 'none'), // ses | resend | none (consola)
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM || 'EventHub <onboarding@resend.dev>',
    },
    // Lambda de reportes detrás de API Gateway (HTTP API) + secreto compartido con los endpoints /internal.
    worker: {
      url: (env.REPORTS_API_URL || '').replace(/\/$/, ''),
      secret: env.INTERNAL_SECRET,
    },
    rules: {
      cancelHoursBefore: Number(env.CANCEL_HOURS_BEFORE) || 24,
      maxTicketsPerReservation: Number(env.MAX_TICKETS_PER_RESERVATION) || 4,
      maxLoginAttempts: Number(env.MAX_LOGIN_ATTEMPTS) || 5,
      lockMinutes: Number(env.LOCK_MINUTES) || 15,
    },
  };
}

module.exports = load();
