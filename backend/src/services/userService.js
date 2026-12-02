const User = require('../models/User');
const AppError = require('../utils/AppError');
const { parsePagination, pageResult } = require('../utils/pagination');
const tokens = require('./tokenService');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function list({ role, q, ...rest }) {
  const pg = parsePagination(rest);
  const filter = {};
  if (role) filter.role = role;
  if (q) filter.$or = [{ name: { $regex: escapeRegex(q), $options: 'i' } }, { email: { $regex: escapeRegex(q), $options: 'i' } }];
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit),
    User.countDocuments(filter),
  ]);
  return pageResult(items.map((u) => u.toSafeJSON()), total, pg);
}

async function update(admin, id, data) {
  if (String(admin.id) === String(id)) throw AppError.badRequest('No puede modificar su propia cuenta desde aquí', 'SELF_UPDATE');
  const user = await User.findByIdAndUpdate(id, data, { new: true });
  if (!user) throw AppError.notFound('Usuario no encontrado');
  if (data.active === false) await tokens.revokeAllForUser(id); // cierra sus sesiones
  return user.toSafeJSON();
}

module.exports = { list, update };
