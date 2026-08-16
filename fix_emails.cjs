const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'tests');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.spec.js'));

for (const file of files) {
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf-8');
  
  // Find the describe block and move email generation inside beforeEach
  // Or just replace the static testEmail with a unique one per login
  
  content = content.replace(/const timestamp = Date\.now\(\);\n\s*const testEmail = `[^`]+`;/, 'let testEmail;');
  content = content.replace(/test\.beforeEach\(async \(\{ page \}\) => \{/, "test.beforeEach(async ({ page }) => {\n    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;");

  fs.writeFileSync(filePath, content, 'utf-8');
}
console.log('Fixed email generation in test files');
