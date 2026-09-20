import { useNavigate } from 'react-router-dom';
import { Package, Layers, Shield } from 'lucide-react';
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
  ];

  return (
    <div className="py-6 max-w-2xl mx-auto">
      <SectionHeader
        icon={Shield}
        iconBgClass="bg-blue-100"
        iconColorClass="text-[#0B5ED7]"
        title={'Admin'}
      />
      <div className="grid sm:grid-cols-2 gap-4">
        {sections.map(({ path, icon: Icon, title, desc }) => (
          <Card
            key={path}
            variant="panel"
            className="p-5 cursor-pointer hover:border-[#0B5ED7] transition-colors"
            onClick={() => navigate(path)}
          >
            <div className="w-10 h-10 rounded-full bg-blue-100 text-[#0B5ED7] flex items-center justify-center mb-3">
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
