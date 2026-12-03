const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const env = require('./config/env');
const routes = require('./routes');
const openapi = require('./docs/openapi');
const { globalLimiter } = require('./middlewares/rateLimit');
const { notFound, errorHandler } = require('./middlewares/error');

const app = express();

app.set('trust proxy', 1); // detrás de proxy (Render/Railway/Fly) para que el rate limit vea la IP real
app.use(helmet());          // cabeceras HTTP de seguridad
app.use(cors({ origin: env.corsOrigins, credentials: true })); // solo orígenes permitidos + cookies
if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev')); // logging de requests
app.use(globalLimiter);     // rate limiting global
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
app.use('/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openapi));
app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
