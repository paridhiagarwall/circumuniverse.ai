import { Op } from 'sequelize';

// Turns a name into a URL-safe slug: lowercase, punctuation stripped (only
// letters, digits, spaces and hyphens survive), runs of whitespace/hyphens
// collapsed to one hyphen, leading/trailing hyphens trimmed. A name with no
// Latin characters at all (e.g. written only in Hindi) would otherwise leave
// an empty, non-unique slug — falls back to a short random suffix instead.
export const slugify = (name) => {
  const base = String(name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Math.random().toString(36).slice(2, 8)}`;
};

// Appends -2, -3, ... until the slug is free in `model` (slug has a unique
// DB constraint — Category/Subcategory/Product all previously generated a
// slug straight from the name with no collision handling, so two
// same-named rows threw an unhandled SequelizeUniqueConstraintError as a
// generic 500). `excludeId` lets an update keep its own current slug
// instead of colliding with itself when the name is unchanged.
export const uniqueSlug = async (model, name, excludeId = null) => {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;
  // Sequential existence checks, not a single query — collisions are rare
  // (they only happen on a real name clash) and the table sizes here are
  // small, so a short loop is simpler than a batch LIKE query.
  // eslint-disable-next-line no-await-in-loop
  while (await model.findOne({ where: excludeId ? { slug, id: { [Op.ne]: excludeId } } : { slug } })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
};
