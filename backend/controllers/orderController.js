import { Order, OrderItem, Timeline, Product, User, sequelize } from '../models/index.js';

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
export const addOrderItems = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { orderType, items, shippingAddress, applyGst, gstNumber, paymentMethod, idempotencyKey } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'No order items' });
    }

    // Idempotency: if this key was already used, return the existing order
    if (idempotencyKey) {
      const existingOrder = await Order.findOne({
        where: { idempotencyKey, userId: req.user.id },
        include: [
          { model: OrderItem, as: 'items' },
          { model: Timeline, as: 'timeline' }
        ]
      });
      if (existingOrder) {
        return res.status(200).json(existingOrder);
      }
    }

    let calculatedTotal = 0;
    const validatedItems = [];

    for (const item of items) {
      if (item.type === 'product' && item.productId) {
        const product = await Product.findByPk(item.productId);
        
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
          catName: item.catName,
          subcatName: item.subcatName
        });
      } else {
        validatedItems.push({
          productId: null,
          type: 'custom',
          nameEn: item.nameEn,
          nameHi: item.nameHi,
          price: null,
          qty: item.qty,
          catName: item.catName,
          subcatName: item.subcatName
        });
      }
    }

    const calculatedGst = (applyGst && gstNumber) ? calculatedTotal * 0.18 : 0;
    const finalTotal = calculatedTotal + calculatedGst;
    
    let calculatedAdvance = 0;
    let paymentStatus = 'Payment Due';
    let paymentStatusHi = 'भुगतान बाकी';
    
    if (paymentMethod === 'pay_now') {
      calculatedAdvance = finalTotal;
      paymentStatus = 'Paid';
      paymentStatusHi = 'भुगतान हो गया';
    } else if (paymentMethod === 'advance') {
      calculatedAdvance = Math.round(finalTotal * 0.20);
      paymentStatus = 'Advance Paid';
      paymentStatusHi = 'अग्रिम भुगतान हो गया';
    }

    const order = await Order.create({
      userId: req.user.id,
      orderType,
      total: finalTotal,
      advance: calculatedAdvance,
      gstAmount: calculatedGst,
      paymentMethod: paymentMethod || 'Bank Transfer',
      paymentStatus,
      paymentStatusHi,
      gstNumber: applyGst ? gstNumber : null,
      shippingAddress: shippingAddress || null,
      idempotencyKey: idempotencyKey || null,
      status: 'Pending',
      statusHi: 'लंबित',
      deliveryDate: shippingAddress?.deliveryDate || null
    }, { transaction });

    for (const vItem of validatedItems) {
      vItem.orderId = order.id;
      await OrderItem.create(vItem, { transaction });
    }

    await Timeline.create({
      status: 'pending',
      label: 'Requirement Received',
      labelHi: 'आवश्यकता प्राप्त हुई',
      done: true,
      date: new Date().toISOString(),
      orderId: order.id
    }, { transaction });

    await Timeline.create({
      status: 'processing',
      label: 'Quotation Shared',
      labelHi: 'कोटेशन भेजा गया',
      done: false,
      orderId: order.id
    }, { transaction });

    await transaction.commit();
    
    // Fetch complete order with associations
    const createdOrder = await Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' }
      ]
    });

    res.status(201).json(createdOrder);
  } catch (error) {
    await transaction.rollback();
    console.error('Error creating order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get all orders (admin gets all, user gets own)
// @route   GET /api/orders
// @access  Private
export const getOrders = async (req, res) => {
  try {
    const where = req.user.role === 'admin' ? {} : { userId: req.user.id };
    
    const orders = await Order.findAll({
      where,
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' },
        { model: User, as: 'user', attributes: ['name', 'phone'] }
      ],
      order: [['createdAt', 'DESC']]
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
    const order = await Order.findByPk(req.params.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' },
        { model: User, as: 'user', attributes: ['name', 'phone', 'email', 'companyName'] }
      ]
    });

    if (order) {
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
    
    const order = await Order.findByPk(req.params.id);
    if(order) {
      await order.update({
        status: status || order.status,
        statusHi: statusHi || order.statusHi,
        paymentStatus: paymentStatus || order.paymentStatus
      });
      res.json(order);
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private/Admin
export const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id);

    if (order) {
      await order.destroy();
      res.json({ message: 'Order removed' });
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
