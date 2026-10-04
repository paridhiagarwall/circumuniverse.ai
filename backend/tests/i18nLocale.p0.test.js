import { describe, it, expect } from 'vitest';
import hi from '../../src/locales/hi.js';
import { translate, pickField } from '../../src/lib/i18nCore.js';

const placeholders = (s) => (s.match(/\{\w+\}/g) || []).sort();

describe('Hindi locale', () => {
  it('has no empty translations', () => {
    const empty = Object.entries(hi).filter(([, v]) => typeof v !== 'string' || !v.trim());
    expect(empty).toEqual([]);
  });

  it('keeps every {placeholder} from the English key in the Hindi text', () => {
    const bad = Object.entries(hi)
      .filter(([k, v]) => placeholders(k).join() !== placeholders(v).join())
      .map(([k]) => k);
    expect(bad).toEqual([]);
  });
});

describe('translate', () => {
  it('returns Hindi for a known key and falls back to English for an unknown one', () => {
    expect(translate('hi', 'Place Order')).toBe(hi['Place Order']);
    expect(translate('hi', 'Never translated string')).toBe('Never translated string');
    expect(translate('en', 'Place Order')).toBe('Place Order');
  });

  it('fills placeholders in both translated and untranslated text', () => {
    expect(translate('hi', 'Pay ₹{amount} Now', { amount: '1,180' })).toContain('1,180');
    expect(translate('en', 'Hello {name}', { name: 'Ravi' })).toBe('Hello Ravi');
    expect(translate('en', 'Hello {name}')).toBe('Hello {name}');
  });
});

describe('pickField', () => {
  const product = { nameEn: 'Brake Pad', nameHi: 'ब्रेक पैड', unitEn: 'pc', unitHi: '  ' };

  it('uses Hindi only in Hindi mode and only when filled in', () => {
    expect(pickField('hi', product, 'name')).toBe('ब्रेक पैड');
    expect(pickField('en', product, 'name')).toBe('Brake Pad');
    expect(pickField('hi', product, 'unit')).toBe('pc'); // blank Hindi falls back
    expect(pickField('hi', null, 'name')).toBe('');
  });
});
