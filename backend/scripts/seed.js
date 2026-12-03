// Crea categorías base y un administrador. Uso: ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run seed
// El seed solo necesita MONGODB_URI; se rellenan los secretos JWT para que la validación de env no falle.
process.env.JWT_ACCESS_SECRET ||= 'seed-only';
process.env.JWT_REFRESH_SECRET ||= 'seed-only';
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Category = require('../src/models/Category');

const CATEGORIES = ['Música', 'Tecnología', 'Deportes', 'Arte y Cultura', 'Gastronomía', 'Negocios', 'Educación'];
const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

(async () => {
  await connectDB(env.mongoUri);
  for (const name of CATEGORIES) {
    await Category.updateOne({ slug: slugify(name) }, { $setOnInsert: { name, slug: slugify(name) } }, { upsert: true });
  }
  const email = (process.env.ADMIN_EMAIL || 'admin@eventhub.local').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    console.log('Categorías creadas. Defina ADMIN_PASSWORD para crear el administrador.');
  } else if (!(await User.exists({ email }))) {
    await User.create({ name: 'Administrador', email, passwordHash: await bcrypt.hash(password, 12), role: 'administrator', emailVerified: true });
    console.log(`Administrador creado: ${email}`);
  } else {
    console.log('El administrador ya existe.');
  }
  await mongoose.disconnect();
})();
