import { useNavigate } from 'react-router-dom';
import { Package, Layers, Shield, ClipboardList, Users } from 'lucide-react';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';

export default function Admin() {
  const navigate = useNavigate();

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
      path: '/admin/audit-log',
      icon: ClipboardList,
      title: 'Audit Log',
      desc: 'See who deleted what, and when.',
    },
    {
      path: '/admin/users',
      icon: UserCog,
      title: 'User Roles',
      desc: 'Promote or demote admins.',
    },
    {
      path: '/admin/customers',
      icon: Users,
      title: 'Customers',
      desc: 'Search a customer and see their full order history.',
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
