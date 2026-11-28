const mongoose = require('mongoose');
const env = require('./env');

async function connectDB(uri = env.mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  // Garantiza que los índices (únicos, parciales, texto) existan antes de atender tráfico.
  await mongoose.syncIndexes();
  return mongoose.connection;
}

module.exports = { connectDB };
