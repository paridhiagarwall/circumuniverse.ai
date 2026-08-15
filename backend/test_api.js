const API_URL = 'http://127.0.0.1:5001/api';
let adminToken = '';
let userToken = '';
let productId = '';
let categoryId = '';

async function testApi() {
  console.log('--- Starting API Tests ---\n');

  try {
    // 1. Register Admin User
    console.log('Testing: POST /api/auth/register (Admin)');
    let res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin User',
        phone: '1234567890',
        email: 'admin@sne.com',
        password: 'password123'
      })
    });
    
    // We expect 201 or 400 (if already exists)
    let raw = await res.text();
    let data;
    try { data = JSON.parse(raw); } catch (e) { throw new Error(`Non-JSON response: ${raw}`); }
    if (res.status === 201) {
      console.log('✅ Passed (User Created)');
      adminToken = data.token;
    } else if (res.status === 400 && data.message.includes('exists')) {
      console.log('✅ Passed (User Exists, logging in instead...)');
      // Login to get token
      res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '1234567890', password: 'password123' })
      });
      data = await res.json();
      adminToken = data.token;
    } else {
      throw new Error(`Failed to register/login: ${JSON.stringify(data)}`);
    }

    // Set user as admin directly in DB for testing
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    await prisma.user.update({
      where: { phone: '1234567890' },
      data: { role: 'admin' }
    });
    await prisma.$disconnect();

    // 2. GET /api/auth/me
    console.log('Testing: GET /api/auth/me');
    res = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    data = await res.json();
    if (res.status === 200 && data.role === 'admin') console.log('✅ Passed');
    else throw new Error('Failed GET /me');

    // 3. POST /api/products (Requires Admin)
    console.log('Testing: POST /api/products (Admin)');
    res = await fetch(`${API_URL}/products`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        nameEn: 'Test Product',
        nameHi: 'टेस्ट प्रोडक्ट',
        categoryId: 'cat1',
        subcategoryId: 'subcat1',
        price: 500,
        inStock: true
      })
    });
    data = await res.json();
    if (res.status === 201) {
      console.log('✅ Passed');
      productId = data.id;
    } else throw new Error(`Failed POST /products: ${JSON.stringify(data)}`);

    // 4. GET /api/products
    console.log('Testing: GET /api/products');
    res = await fetch(`${API_URL}/products`);
    data = await res.json();
    if (res.status === 200 && data.products.length > 0) console.log('✅ Passed');
    else throw new Error('Failed GET /products');

    // 5. POST /api/cart
    console.log('Testing: POST /api/cart');
    res = await fetch(`${API_URL}/cart`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        productId,
        type: 'product',
        nameEn: 'Test Product',
        qty: 2,
        orderType: 'now'
      })
    });
    data = await res.json();
    if (res.status === 201) console.log('✅ Passed');
    else throw new Error(`Failed POST /cart: ${JSON.stringify(data)}`);

    // 6. POST /api/orders (Testing Stock Validation & Total Calculation)
    console.log('Testing: POST /api/orders');
    res = await fetch(`${API_URL}/orders`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        orderType: 'now',
        items: [{ productId, type: 'product', qty: 2 }]
      })
    });
    data = await res.json();
    if (res.status === 201 && data.total === 1000) console.log('✅ Passed'); // 500 * 2 = 1000
    else throw new Error(`Failed POST /orders: ${JSON.stringify(data)}`);

    console.log('\nAll core endpoints tested successfully!');

  } catch (err) {
    console.error('\n❌ Test Failed:', err.message);
  }
}

testApi();
