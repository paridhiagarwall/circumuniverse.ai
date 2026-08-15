import prisma from '../config/prisma.js';

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
export const addOrderItems = async (req, res) => {
  try {
    const { orderType, items } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'No order items' });
    }

    let calculatedTotal = 0;
    const validatedItems = [];

    // Validate stock and calculate total from backend
    for (const item of items) {
      if (item.type === 'product' && item.productId) {
        const product = await prisma.product.findUnique({ where: { id: item.productId } });
        
        if (!product) {
          return res.status(404).json({ message: `Product not found: ${item.productId}` });
        }
        
        if (!product.inStock) {
          return res.status(400).json({ message: `Product is out of stock: ${product.nameEn}` });
        }

        calculatedTotal += product.price * item.qty;
        
        validatedItems.push({
          productId: product.id,
          type: 'product',
          nameEn: product.nameEn,
          nameHi: product.nameHi,
          price: product.price,
          qty: item.qty,
          catName: item.catName, // Can be fetched from category if strictly needed
          subcatName: item.subcatName
        });
      } else {
        // Custom items
        validatedItems.push({
          type: 'custom',
          nameEn: item.nameEn,
          nameHi: item.nameHi,
          qty: item.qty,
          catName: item.catName,
          subcatName: item.subcatName
        });
      }
    }

    // Determine GST and Advance based on total (if custom business logic applies)
    const gstAmount = calculatedTotal * 0.18; // Example 18% GST

    const order = await prisma.order.create({
      data: {
        userId: req.user.id,
        orderType,
        total: calculatedTotal,
        gstAmount,
        status: 'Pending',
        statusHi: 'लंबित',
        items: {
          create: validatedItems
        },
        timeline: {
          create: [
            {
              status: 'pending',
              label: 'Requirement Received',
              labelHi: 'आवश्यकता प्राप्त हुई',
              done: true,
              date: new Date().toISOString()
            },
            {
              status: 'processing',
              label: 'Quotation Shared',
              labelHi: 'कोटेशन भेजा गया',
              done: false
            }
          ]
        }
      },
      include: {
        items: true,
        timeline: true
      }
    });

    res.status(201).json(order);
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get all orders (admin gets all, user gets own)
// @route   GET /api/orders
// @access  Private
export const getOrders = async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { userId: req.user.id };
    
    const orders = await prisma.order.findMany({
      where: filter,
      include: {
        items: true,
        user: { select: { name: true, phone: true } }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });
    
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private
export const getOrderById = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: true,
        timeline: true,
        user: { select: { name: true, phone: true, email: true, companyName: true } }
      }
    });

    if (order) {
      // Check auth ownership
      if (req.user.role !== 'admin' && order.userId !== req.user.id) {
        return res.status(403).json({ message: 'Not authorized to view this order' });
      }
      res.json(order);
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update order status
// @route   PUT /api/orders/:id
// @access  Private/Admin
export const updateOrder = async (req, res) => {
  try {
    const { status, statusHi, paymentStatus } = req.body;
    
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        ...(status && { status }),
        ...(statusHi && { statusHi }),
        ...(paymentStatus && { paymentStatus })
      }
    });

    res.json(order);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private/Admin
export const deleteOrder = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });

    if (order) {
      await prisma.order.delete({ where: { id: req.params.id } });
      res.json({ message: 'Order removed' });
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
