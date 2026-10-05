-- Category and subcategory Hindi names follow the same rule as product names: the
-- English name written in Hindi letters, not a Hindi word (see docs/HINDI_STYLE.md).
-- The live catalogue used the Hindi word for "lubricant" in three names. Each update
-- is guarded on the exact old value, so it touches only those rows and is a no-op
-- anywhere else or when run twice.
UPDATE "Category" SET "nameHi" = 'ऑटोमोटिव लुब्रिकेंट'
WHERE "nameEn" = 'Automotive Lubricants' AND "nameHi" = 'ऑटोमोटिव स्नेहक';
UPDATE "Subcategory" SET "nameHi" = 'एनबीसी लुब्रिकेंट'
WHERE "nameEn" = 'NBC Lubricants' AND "nameHi" = 'एनबीसी स्नेहक';
UPDATE "Subcategory" SET "nameHi" = 'मैक्सो लुब्रिकेंट'
WHERE "nameEn" = 'MAXO Lubricants' AND "nameHi" = 'मैक्सो स्नेहक';
