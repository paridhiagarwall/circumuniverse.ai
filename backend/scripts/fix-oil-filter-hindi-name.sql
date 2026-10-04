-- Product Hindi names are the English name written in Hindi letters, not a
-- translation. The seeded "Oil Filter X-200" had the translated word for oil
-- ("तेल"). Guarded on the exact old value, so it only touches that one row and
-- is a no-op anywhere else or when run twice.
UPDATE "Product"
SET "nameHi" = 'ऑयल फ़िल्टर एक्स-200'
WHERE "nameEn" = 'Oil Filter X-200'
  AND "nameHi" = 'तेल फ़िल्टर एक्स-200';
