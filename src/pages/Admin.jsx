import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Layers, Shield, ClipboardList, SlidersHorizontal, MessageSquare, Users, FileUp, UserCog, Clock, PackageX, Tags, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import SetupChecklist from '../components/SetupChecklist';

export default function Admin() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    apiFetch('/admin/dashboard-summary').then(setSummary).catch(() => setSummary(null));
  }, []);

  const stats = summary ? [
    { label: 'Pending quotations', value: summary.pendingQuotations },
    { label: 'Paid, awaiting dispatch', value: summary.needsDispatch },
    { label: "Today's dispatch queue", value: summary.todayDispatchQueue },
  ] : [];

  const sections = [
    {
      path: '/admin/products',
      icon: Package,
      title: 'Products',
      desc: 'Create, edit, and remove catalogue products.',
    },
    {
      path: '/admin/categories',
      icon: Layers,
      title: 'Categories',
      desc: 'Manage categories and subcategories.',
    },
    {
      path: '/admin/products/import',
      icon: FileUp,
      title: 'Import Products',
      desc: 'Bulk add products from a CSV or Excel file.',
    },
    {
      path: '/admin/audit-log',
      icon: ClipboardList,
      title: 'Audit Log',
      desc: 'See who deleted what, and when.',
    },
    {
      path: '/admin/users',
      icon: UserCog,
      title: 'User Roles',
      desc: 'Give people a role, from admin to your own.',
    },
    {
      path: '/admin/roles',
      icon: ShieldCheck,
      title: 'Custom Roles',
      desc: 'Make roles with only the access you choose.',
    },
    {
      path: '/admin/settings',
      icon: SlidersHorizontal,
      title: 'Business Settings',
      desc: 'Seller details, freight, cancellation, legal text.',
    },
    {
      path: '/admin/support',
      icon: MessageSquare,
      title: 'Support',
      desc: 'Orders where a customer is waiting for a reply.',
    },
    {
      path: '/admin/quotations',
      icon: Clock,
      title: 'Quotations',
      desc: 'Unquoted items and quotes nearing expiry.',
    },
    {
      path: '/admin/out-of-stock',
      icon: PackageX,
      title: 'Out of Stock',
      desc: 'Products to restock.',
    },
    {
      path: '/admin/customers',
      icon: Users,
      title: 'Customers',
      desc: 'Search a customer and see their full order history.',
    },
    {
      path: '/admin/customer-groups',
      icon: Tags,
      title: 'Customer Groups',
      desc: 'Give a group of customers a percentage off.',
    },
  ];

  return (
    <div className="py-6 max-w-2xl mx-auto">
      <SectionHeader
        icon={Shield}
        iconBgClass="bg-primary-tint-strong"
        iconColorClass="text-primary"
        title={'Admin'}
      />
      <SetupChecklist />
      {stats.length > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-6">
          {stats.map(({ label, value }) => (
            <Card key={label} variant="panel" className="p-4 text-center">
              <p className="text-2xl font-bold text-slate-900 m-0">{value}</p>
              <p className="text-xs text-slate-500 mt-1 m-0">{label}</p>
            </Card>
          ))}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        {sections.map(({ path, icon: Icon, title, desc }) => (
          <Card
            key={path}
            variant="panel"
            className="p-5 cursor-pointer hover:border-primary transition-colors"
            onClick={() => navigate(path)}
          >
            <div className="w-10 h-10 rounded-full bg-primary-tint-strong text-primary flex items-center justify-center mb-3">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 mb-1">{title}</h3>
            <p className="text-sm text-slate-500">{desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
