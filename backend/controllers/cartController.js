import prisma from '../config/prisma.js';

// @desc    Get user cart
// @route   GET /api/cart
// @access  Private
export const getCart = async (req, res) => {
  try {
    const cartItems = await prisma.cartItem.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(cartItems);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Add item to cart
// @route   POST /api/cart
// @access  Private
export const addToCart = async (req, res) => {
  try {
    const { productId, type, nameEn, nameHi, price, qty, orderType } = req.body;

    // Optional: check if product exists and is in stock
    if (type === 'product' && productId) {
      const product = await prisma.product.findUnique({ where: { id: productId } });
      if (!product || !product.inStock) {
        return res.status(400).json({ message: 'Product not available' });
      }
    }

    // Check if item already exists in cart for this orderType
    if (productId) {
      const existingItem = await prisma.cartItem.findFirst({
        where: { userId: req.user.id, productId, orderType }
      });

      if (existingItem) {
        const updatedItem = await prisma.cartItem.update({
          where: { id: existingItem.id },
          data: { qty: existingItem.qty + qty }
        });
        return res.json(updatedItem);
      }
    }

    const cartItem = await prisma.cartItem.create({
      data: {
        userId: req.user.id,
        productId,
        type,
        nameEn,
        nameHi,
        price,
        qty,
        orderType
      }
    });

    res.status(201).json(cartItem);
  } catch (error) {
    console.error('Error adding to cart:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update cart item
// @route   PUT /api/cart/:id
// @access  Private
export const updateCartItem = async (req, res) => {
  try {
    const { qty } = req.body;
    
    const cartItem = await prisma.cartItem.findUnique({ where: { id: req.params.id } });

    if (cartItem && cartItem.userId === req.user.id) {
      const updatedItem = await prisma.cartItem.update({
        where: { id: req.params.id },
        data: { qty }
      });
      res.json(updatedItem);
    } else {
      res.status(404).json({ message: 'Item not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Remove item from cart
// @route   DELETE /api/cart/:id
// @access  Private
export const removeCartItem = async (req, res) => {
  try {
    const cartItem = await prisma.cartItem.findUnique({ where: { id: req.params.id } });

    if (cartItem && cartItem.userId === req.user.id) {
      await prisma.cartItem.delete({ where: { id: req.params.id } });
      res.json({ message: 'Item removed from cart' });
    } else {
      res.status(404).json({ message: 'Item not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
