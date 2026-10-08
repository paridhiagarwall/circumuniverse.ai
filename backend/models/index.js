import sequelize from '../config/database.js';
import { DEFAULT_TENANT_ID } from './tenantColumn.js';
import Tenant from './Tenant.js';
import TenantMembership from './TenantMembership.js';
import TenantRole from './TenantRole.js';
import Plan from './Plan.js';
import Subscription from './Subscription.js';
import UsageRecord from './UsageRecord.js';
import BillingEvent from './BillingEvent.js';
import SupportAccessGrant from './SupportAccessGrant.js';
import Payment from './Payment.js';
import CustomerPrice from './CustomerPrice.js';
import Supplier from './Supplier.js';
import SupplierProduct from './SupplierProduct.js';
import CustomerProfile from './CustomerProfile.js';
import CustomerGroup from './CustomerGroup.js';
import ProductAttributeDefinition from './ProductAttributeDefinition.js';
import ProductAttributeValue from './ProductAttributeValue.js';
import User from './User.js';
import Category from './Category.js';
import Subcategory from './Subcategory.js';
import Product from './Product.js';
import ProductSpec from './ProductSpec.js';
import Order from './Order.js';
import OrderItem from './OrderItem.js';
import Timeline from './Timeline.js';
import CartItem from './CartItem.js';
import WishlistItem from './WishlistItem.js';
import SavedAddress from './SavedAddress.js';
import OrderMessage from './OrderMessage.js';
import AppSetting from './AppSetting.js';
import Invoice from './Invoice.js';
import ProductTax from './ProductTax.js';
import CreditNote from './CreditNote.js';
import OrderCharge from './OrderCharge.js';
import DeletedAccount from './DeletedAccount.js';
import PushSubscription from './PushSubscription.js';
import ProductStock from './ProductStock.js';
import StockMovement from './StockMovement.js';
import ProductPriceTier from './ProductPriceTier.js';
import InvoiceCounter from './InvoiceCounter.js';
import Review from './Review.js';
import Quotation from './Quotation.js';
import Session from './Session.js';
import CircumlyFeedback from './CircumlyFeedback.js';
import AdminAuditLog from './AdminAuditLog.js';

// Relationships

// Category -> Subcategories
Category.hasMany(Subcategory, { foreignKey: 'categoryId', as: 'subcategories' });
Subcategory.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

// Category -> Products
Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });
Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

// Subcategory -> Products
Subcategory.hasMany(Product, { foreignKey: 'subcategoryId', as: 'products' });
Product.belongsTo(Subcategory, { foreignKey: 'subcategoryId', as: 'subcategory' });

// Product -> Specs
Product.hasMany(ProductSpec, { foreignKey: 'productId', as: 'specs', onDelete: 'CASCADE' });
ProductSpec.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// User -> Orders
User.hasMany(Order, { foreignKey: 'userId', as: 'orders' });
Order.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Order -> Items, Timeline
Supplier.hasMany(SupplierProduct, { foreignKey: 'supplierId', as: 'products', onDelete: 'CASCADE' });
SupplierProduct.belongsTo(Supplier, { foreignKey: 'supplierId', as: 'supplier' });
SupplierProduct.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
Product.hasMany(ProductAttributeValue, { foreignKey: 'productId', as: 'attributeValues', onDelete: 'CASCADE' });
ProductAttributeValue.belongsTo(ProductAttributeDefinition, { foreignKey: 'definitionId', as: 'definition' });

Order.hasMany(Payment, { foreignKey: 'orderId', as: 'payments', onDelete: 'CASCADE' });
Payment.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

Order.hasMany(OrderItem, { foreignKey: 'orderId', as: 'items', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

Order.hasMany(Timeline, { foreignKey: 'orderId', as: 'timeline', onDelete: 'CASCADE' });
Timeline.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

// User -> CartItems
User.hasMany(CartItem, { foreignKey: 'userId', as: 'cartItems' });
CartItem.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// CartItem -> Product (catalog display fields like image/unit come from here at
// read time instead of being duplicated onto CartItem)
Product.hasMany(CartItem, { foreignKey: 'productId', as: 'cartItems' });
CartItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// User/Product -> WishlistItems (saved for later, separate from the cart)
User.hasMany(WishlistItem, { foreignKey: 'userId', as: 'wishlistItems', onDelete: 'CASCADE' });
WishlistItem.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Product.hasMany(WishlistItem, { foreignKey: 'productId', as: 'wishlistItems', onDelete: 'CASCADE' });
WishlistItem.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// User -> SavedAddresses (address book offered at checkout)
User.hasMany(SavedAddress, { foreignKey: 'userId', as: 'savedAddresses', onDelete: 'CASCADE' });
SavedAddress.belongsTo(User, { foreignKey: 'userId', as: 'user' });
// User/Product -> Reviews (one per user per product, verified purchase only)
User.hasMany(Review, { foreignKey: 'userId', as: 'reviews', onDelete: 'CASCADE' });
Review.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Product.hasMany(Review, { foreignKey: 'productId', as: 'reviews', onDelete: 'CASCADE' });
Review.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// Order -> OrderMessages (per-order support thread)
Order.hasMany(OrderMessage, { foreignKey: 'orderId', as: 'messages', onDelete: 'CASCADE' });
OrderMessage.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
OrderMessage.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });

// Order -> Invoice (one tax invoice per order)
Order.hasOne(Invoice, { foreignKey: 'orderId', as: 'invoice', onDelete: 'CASCADE' });
Order.hasOne(OrderCharge, { foreignKey: 'orderId', as: 'charges', onDelete: 'CASCADE' });
OrderCharge.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
Invoice.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
Invoice.hasMany(CreditNote, { foreignKey: 'invoiceId', as: 'creditNotes', onDelete: 'CASCADE' });
CreditNote.belongsTo(Invoice, { foreignKey: 'invoiceId', as: 'invoice' });

// User -> PushSubscriptions (browsers allowed to receive order notifications)
User.hasMany(PushSubscription, { foreignKey: 'userId', as: 'pushSubscriptions', onDelete: 'CASCADE' });
PushSubscription.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Product -> ProductStock (optional tracked quantity)
Product.hasOne(ProductStock, { foreignKey: 'productId', as: 'stock', onDelete: 'CASCADE' });
ProductStock.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// OrderItem -> Quotations (version history for custom-item pricing)
OrderItem.hasMany(Quotation, { foreignKey: 'orderItemId', as: 'quotations', onDelete: 'CASCADE' });
Quotation.belongsTo(OrderItem, { foreignKey: 'orderItemId', as: 'orderItem' });
Order.hasMany(Quotation, { foreignKey: 'orderId', as: 'quotations', onDelete: 'CASCADE' });
Quotation.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });
Quotation.belongsTo(User, { foreignKey: 'quotedByUserId', as: 'quotedBy' });

// User -> Sessions (one per issued JWT — see Session.js)
User.hasMany(Session, { foreignKey: 'userId', as: 'sessions', onDelete: 'CASCADE' });
Session.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User -> CircumlyFeedback (thumbs up/down on the assistant)
User.hasMany(CircumlyFeedback, { foreignKey: 'userId', as: 'circumlyFeedback', onDelete: 'CASCADE' });
CircumlyFeedback.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Tenant.hasOne(Subscription, { foreignKey: 'tenantId', as: 'subscription' });
Subscription.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });
Subscription.belongsTo(Plan, { foreignKey: 'planKey', as: 'plan' });

User.hasMany(TenantMembership, { foreignKey: 'userId', as: 'memberships' });
TenantMembership.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Tenant.hasMany(TenantMembership, { foreignKey: 'tenantId', as: 'memberships' });
TenantMembership.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

// User (admin) -> AdminAuditLog — never cascaded: the log must survive even
// if the admin account that performed the action is later removed.
User.hasMany(AdminAuditLog, { foreignKey: 'adminId', as: 'adminAuditLogs' });
AdminAuditLog.belongsTo(User, { foreignKey: 'adminId', as: 'admin' });

// Sync wrapper function if needed
export const syncDb = async () => {
  await sequelize.sync({ alter: false });
};

// Makes sure Tenant 1 (the original business) exists. The production migration
// inserts it; this covers a brand new database built by sync() and is a no-op
// everywhere else.
export const ensureDefaultTenant = async () => {
  await Tenant.findOrCreate({
    where: { id: DEFAULT_TENANT_ID },
    defaults: { id: DEFAULT_TENANT_ID, slug: 'sne', name: 'SNE', status: 'active' },
  });
};

// Plans must exist before any subscription references them.
export const ensureDefaultSubscription = async () => {
  await Plan.findOrCreate({ where: { key: 'internal' }, defaults: { key: 'internal', name: 'Internal', trialDays: 0, active: false, limits: {} } });
  await Subscription.findOrCreate({
    where: { tenantId: DEFAULT_TENANT_ID },
    defaults: { tenantId: DEFAULT_TENANT_ID, planKey: 'internal', status: 'active' },
  });
};

export {
  sequelize,
  Tenant,
  TenantMembership,
  TenantRole,
  Plan,
  Subscription,
  UsageRecord,
  BillingEvent,
  SupportAccessGrant,
  Payment,
  CustomerPrice,
  Supplier,
  SupplierProduct,
  CustomerProfile,
  CustomerGroup,
  ProductAttributeDefinition,
  ProductAttributeValue,
  User,
  Category,
  Subcategory,
  Product,
  ProductSpec,
  Order,
  OrderItem,
  Timeline,
  CartItem,
  WishlistItem,
  SavedAddress,
  OrderMessage,
  AppSetting,
  Invoice,
  ProductTax,
  CreditNote,
  OrderCharge,
  DeletedAccount,
  PushSubscription,
  ProductStock,
  StockMovement,
  ProductPriceTier,
  InvoiceCounter,
  Review,
  Quotation,
  Session,
  CircumlyFeedback,
  AdminAuditLog
};
