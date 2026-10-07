// Storefront branding is data, not markup: every field is checked here before it
// is stored, so the page can use it without escaping tricks.
const HEX = /^#[0-9a-fA-F]{6}$/;

// Returns { value } with a cleaned brand object, or { error }. Unknown keys are
// dropped; an empty string clears a field.
export const validateBrand = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'brand must be an object' };
  const out = {};
  if (input.tagline !== undefined) {
    if (typeof input.tagline !== 'string' || input.tagline.length > 120) return { error: 'tagline must be text of at most 120 characters' };
    if (input.tagline.trim()) out.tagline = input.tagline.trim();
  }
  if (input.primaryColor !== undefined) {
    if (input.primaryColor !== '' && !(typeof input.primaryColor === 'string' && HEX.test(input.primaryColor))) {
      return { error: 'primaryColor must look like #1a2b3c' };
    }
    if (input.primaryColor) out.primaryColor = input.primaryColor.toLowerCase();
  }
  if (input.logoUrl !== undefined) {
    if (input.logoUrl !== '') {
      let u;
      try { u = new URL(input.logoUrl); } catch { return { error: 'logoUrl must be a valid https URL' }; }
      if (u.protocol !== 'https:' || input.logoUrl.length > 500) return { error: 'logoUrl must be a valid https URL' };
      out.logoUrl = u.toString();
    }
  }
  return { value: out };
};

// What the public may see about a storefront.
export const presentStorefront = (tenant) => ({
  slug: tenant.slug,
  name: tenant.name,
  brand: tenant.brand || {},
});
