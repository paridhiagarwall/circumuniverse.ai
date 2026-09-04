import express from 'express';
import cors from 'cors';
import path from 'node:path';

import authRoutes from './routes/authRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.send('SNE B2B API (Sequelize ORM Edition) is running...');
});

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/cart', cartRoutes);
// Serving uploaded files (GET) needs no auth — the URL itself (a random UUID
// filename) is the only thing gating access, same tradeoff as any other
// unguessable-link file host. Uploading (POST, below) does require auth.
app.use('/api/uploads/requirements', express.static(path.join(process.cwd(), 'uploads', 'requirements')));
app.use('/api/uploads', uploadRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
