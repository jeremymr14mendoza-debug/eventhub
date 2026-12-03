const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');

(async () => {
  await connectDB();
  const server = app.listen(env.port, () => console.log(`EventHub API en http://localhost:${env.port} (docs: /docs)`));
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
})().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err.message);
  process.exit(1);
});
