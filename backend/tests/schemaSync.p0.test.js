import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sequelize } from '../models/index.js';

// schema.sql is the bootstrap for a fresh database, while the app runs on the
// Sequelize models. When the two drift (User.phoneCountry once existed only in
// the model), a database built from schema.sql breaks sign-up and login. This
// keeps them honest on every CI run.
const schemaSql = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schema.sql'), 'utf8');

const parseTables = () => {
  const tables = {};
  for (const m of schemaSql.matchAll(/CREATE TABLE "(\w+)" \(([\s\S]*?)\n\);/g)) {
    const cols = {};
    for (const line of m[2].split('\n')) {
      const c = line.match(/^\s+"(\w+)"\s+[A-Z]/);
      if (c) cols[c[1]] = /NOT NULL|PRIMARY KEY/.test(line);
    }
    tables[m[1]] = cols;
  }
  return tables;
};

describe('SNE-TC-1201: Sequelize models match schema.sql', () => {
  const tables = parseTables();
  const models = Object.values(sequelize.models);

  it('finds every model in schema.sql', () => {
    expect(models.length).toBeGreaterThan(5);
    expect(models.filter((m) => !tables[m.name]).map((m) => m.name)).toEqual([]);
  });

  it.each(models.map((m) => [m.name, m]))('%s: same columns in the model and schema.sql', (name, model) => {
    const modelCols = Object.keys(model.rawAttributes).sort();
    const sqlCols = Object.keys(tables[name] || {}).sort();
    expect(sqlCols).toEqual(modelCols);
  });

  it.each(models.map((m) => [m.name, m]))('%s: the database is never looser than the model about NOT NULL', (name, model) => {
    // A column the model requires must also be required by the database, or
    // rows the app could never write would still be accepted.
    const looser = Object.entries(model.rawAttributes)
      .filter(([, attr]) => attr.allowNull === false || attr.primaryKey)
      .map(([col]) => col)
      .filter((col) => tables[name]?.[col] === false);
    expect(looser).toEqual([]);
  });
});
