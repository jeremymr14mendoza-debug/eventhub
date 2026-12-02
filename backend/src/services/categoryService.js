const Category = require('../models/Category');
const Event = require('../models/Event');
const AppError = require('../utils/AppError');

const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const dto = (c) => ({ id: String(c._id), name: c.name, slug: c.slug, description: c.description });

const list = async () => (await Category.find().sort({ name: 1 })).map(dto);

async function create({ name, description }) {
  if (await Category.exists({ slug: slugify(name) })) throw AppError.conflict('La categoría ya existe', 'CATEGORY_EXISTS');
  return dto(await Category.create({ name, description, slug: slugify(name) }));
}

async function update(id, { name, description }) {
  const cat = await Category.findById(id);
  if (!cat) throw AppError.notFound('Categoría no encontrada');
  if (await Category.exists({ slug: slugify(name), _id: { $ne: id } })) throw AppError.conflict('La categoría ya existe', 'CATEGORY_EXISTS');
  Object.assign(cat, { name, slug: slugify(name), description });
  await cat.save();
  return dto(cat);
}

async function remove(id) {
  if (await Event.exists({ category: id })) throw AppError.conflict('No se puede eliminar: hay eventos usando esta categoría', 'CATEGORY_IN_USE');
  const res = await Category.findByIdAndDelete(id);
  if (!res) throw AppError.notFound('Categoría no encontrada');
}

module.exports = { list, create, update, remove };
