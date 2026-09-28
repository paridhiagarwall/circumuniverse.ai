// Prints a read-only SQL query that reports where a live database differs from
// the Sequelize models: a missing table or column, or a column the model
// requires to be NOT NULL that the database allows to be empty. An empty result
// means the database matches the app. Generated from the models so it can never
// drift from them.
//
//   node scripts/print-schema-check-sql.js > /tmp/check.sql
//   supabase db query --linked --project-ref <ref> -f /tmp/check.sql
import { sequelize } from '../models/index.js';

const rows = Object.values(sequelize.models)
  .flatMap((model) => Object.entries(model.rawAttributes).map(([col, attr]) => {
    const notNull = attr.allowNull === false || Boolean(attr.primaryKey);
    return `    ('${model.tableName}', '${col}', ${notNull})`;
  }))
  .sort();

console.log(`WITH expected(tbl, col, model_not_null) AS (
  VALUES
${rows.join(',\n')}
)
SELECT e.tbl AS "table",
       e.col AS "column",
       CASE
         WHEN c.column_name IS NULL THEN 'MISSING'
         ELSE 'ALLOWS NULL (model requires NOT NULL)'
       END AS problem
FROM expected e
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public' AND c.table_name = e.tbl AND c.column_name = e.col
WHERE c.column_name IS NULL
   OR (e.model_not_null AND c.is_nullable = 'YES')
ORDER BY 1, 2;`);
process.exit(0);
