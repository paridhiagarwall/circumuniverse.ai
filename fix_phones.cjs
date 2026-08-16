const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'tests');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.spec.js'));

for (const file of files) {
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf-8');
  
  // Add testPhone declaration in beforeEach
  content = content.replace(/testEmail = `test_\$\{Date.now\(\)\}_\$\{Math\.floor\(Math\.random\(\) \* 1000\)\}\@example\.com`;/g, 
    "testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;\n    let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();"
  );
  
  // Replace static phone numbers in getByLabel(/mobile number/i).fill('...')
  content = content.replace(/getByLabel\(\/mobile number\/i\)\.fill\('\d{10}'\)/g, "getByLabel(/mobile number/i).fill(testPhone)");

  fs.writeFileSync(filePath, content, 'utf-8');
}
console.log('Fixed phone generation in test files');
