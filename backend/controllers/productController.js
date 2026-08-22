import { Op } from 'sequelize';
import { Product, ProductSpec } from '../models/index.js';

// @desc    Fetch all products with pagination, search, and filtering
// @route   GET /api/products
// @access  Private (any authenticated user)
export const getProducts = async (req, res) => {
  try {
    const pageSize = Number(req.query.pageSize) || 10;
    const page = Number(req.query.page) || 1;
    const offset = (page - 1) * pageSize;
    const keyword = req.query.keyword || '';
    const categoryId = req.query.category || '';
    const sort = req.query.sort || 'newest';

    const where = {};
    if (keyword) {
      where[Op.or] = [
        { nameEn: { [Op.iLike]: `%${keyword}%` } },
        { nameHi: { [Op.iLike]: `%${keyword}%` } },
        { brand: { [Op.iLike]: `%${keyword}%` } }
      ];
    }
    if (categoryId) {
      where.categoryId = categoryId;
    }

    let order = [['createdAt', 'DESC']];
    if (sort === 'price_asc') order = [['price', 'ASC']];
    if (sort === 'price_desc') order = [['price', 'DESC']];
    if (sort === 'popular') order = [['ordersCount', 'DESC']];

    const { count, rows } = await Product.findAndCountAll({
      where,
      limit: pageSize,
      offset,
      order,
      include: [{ model: ProductSpec, as: 'specs' }]
    });

    res.json({
      products: rows,
      page,
      pages: Math.ceil(count / pageSize),
      total: count
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Fetch single product
// @route   GET /api/products/:id
// @access  Private (any authenticated user)
export const getProductById = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [{ model: ProductSpec, as: 'specs' }]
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
    
    if(!nameEn || !nameHi || !categoryId || !subcategoryId || !price) {
        return res.status(400).json({ message: 'Missing required fields' });
    }

    const slug = nameEn.toLowerCase().replace(/ /g, '-');

    const product = await Product.create({
      slug,
      nameEn,
      nameHi,
      categoryId,
      subcategoryId,
      price,
      brand,
      image,
      detailsEn,
      detailsHi,
      inStock: inStock !== undefined ? inStock : true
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

    const product = await Product.findByPk(req.params.id);

    if (product) {
      await product.update({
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
      });
      res.json(product);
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
    const product = await Product.findByPk(req.params.id);

    if (product) {
      await product.destroy();
      res.json({ message: 'Product removed' });
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
