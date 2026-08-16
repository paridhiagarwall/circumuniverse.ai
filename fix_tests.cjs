const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'tests');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.spec.js'));

for (const file of files) {
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf-8');
  content = content.replace(/getByLabel\(\/email address\/i\)/g, "getByLabel('Email')");
  fs.writeFileSync(filePath, content, 'utf-8');
}
console.log('Fixed email locators in test files');
