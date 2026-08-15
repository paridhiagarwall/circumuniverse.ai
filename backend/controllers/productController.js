import prisma from '../config/prisma.js';

// @desc    Fetch all products with pagination, search, and filtering
// @route   GET /api/products
// @access  Public
export const getProducts = async (req, res) => {
  try {
    const pageSize = Number(req.query.pageSize) || 10;
    const page = Number(req.query.page) || 1;
    const skip = (page - 1) * pageSize;
    const keyword = req.query.keyword || '';
    const categoryId = req.query.category || '';
    const sort = req.query.sort || 'newest';

    const where = {
      ...(keyword && {
        OR: [
          { nameEn: { contains: keyword } },
          { nameHi: { contains: keyword } },
          { brand: { contains: keyword } }
        ]
      }),
      ...(categoryId && { categoryId })
    };

    let orderBy = { createdAt: 'desc' };
    if (sort === 'price_asc') orderBy = { price: 'asc' };
    if (sort === 'price_desc') orderBy = { price: 'desc' };
    if (sort === 'popular') orderBy = { ordersCount: 'desc' };

    const total = await prisma.product.count({ where });
    const products = await prisma.product.findMany({
      where,
      skip,
      take: pageSize,
      orderBy,
      include: {
        specs: true
      }
    });

    res.json({
      products,
      page,
      pages: Math.ceil(total / pageSize),
      total
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Fetch single product
// @route   GET /api/products/:id
// @access  Public
export const getProductById = async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { specs: true }
    });

    if (product) {
      res.json(product);
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Create a product
// @route   POST /api/products
// @access  Private/Admin
export const createProduct = async (req, res) => {
  try {
    const { nameEn, nameHi, categoryId, subcategoryId, price, brand, image, detailsEn, detailsHi, inStock } = req.body;
    
    // Quick validation
    if(!nameEn || !nameHi || !categoryId || !subcategoryId || !price) {
        return res.status(400).json({ message: 'Missing required fields' });
    }

    const product = await prisma.product.create({
      data: {
        slug: nameEn.toLowerCase().replace(/ /g, '-'), // Basic slug
        nameEn,
        nameHi,
        categoryId,
        subcategoryId,
        price,
        brand,
        image,
        detailsEn,
        detailsHi,
        inStock
      },
    });

    res.status(201).json(product);
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update a product
// @route   PUT /api/products/:id
// @access  Private/Admin
export const updateProduct = async (req, res) => {
  try {
    const { nameEn, nameHi, categoryId, subcategoryId, price, brand, image, detailsEn, detailsHi, inStock } = req.body;

    const product = await prisma.product.findUnique({ where: { id: req.params.id } });

    if (product) {
      const updatedProduct = await prisma.product.update({
        where: { id: req.params.id },
        data: {
          nameEn: nameEn || product.nameEn,
          nameHi: nameHi || product.nameHi,
          categoryId: categoryId || product.categoryId,
          subcategoryId: subcategoryId || product.subcategoryId,
          price: price || product.price,
          brand: brand || product.brand,
          image: image || product.image,
          detailsEn: detailsEn || product.detailsEn,
          detailsHi: detailsHi || product.detailsHi,
          inStock: inStock !== undefined ? inStock : product.inStock
        }
      });
      res.json(updatedProduct);
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete a product
// @route   DELETE /api/products/:id
// @access  Private/Admin
export const deleteProduct = async (req, res) => {
  try {
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });

    if (product) {
      await prisma.product.delete({ where: { id: req.params.id } });
      res.json({ message: 'Product removed' });
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
