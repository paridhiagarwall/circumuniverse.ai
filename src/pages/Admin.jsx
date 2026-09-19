import { useNavigate } from 'react-router-dom';
import { Package, Layers, Shield } from 'lucide-react';
import { useLang } from '../contexts/LangContext';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';

export default function Admin() {
  const { lang } = useLang();
  const navigate = useNavigate();

  const sections = [
    {
      path: '/admin/products',
      icon: Package,
      titleEn: 'Products',
      titleHi: 'उत्पाद',
      descEn: 'Create, edit, and remove catalogue products.',
      descHi: 'कैटलॉग उत्पाद बनाएं, संपादित करें और हटाएं।',
    },
    {
      path: '/admin/categories',
      icon: Layers,
      titleEn: 'Categories',
      titleHi: 'श्रेणियाँ',
      descEn: 'Manage categories and subcategories.',
      descHi: 'श्रेणियाँ और उपश्रेणियाँ प्रबंधित करें।',
    },
  ];

  return (
    <div className="py-6 max-w-2xl mx-auto">
      <SectionHeader
        icon={Shield}
        iconBgClass="bg-blue-100"
        iconColorClass="text-[#0B5ED7]"
        title={lang === 'en' ? 'Admin' : 'व्यवस्थापक'}
      />
      <div className="grid sm:grid-cols-2 gap-4">
        {sections.map(({ path, icon: Icon, titleEn, titleHi, descEn, descHi }) => (
          <Card
            key={path}
            variant="panel"
            className="p-5 cursor-pointer hover:border-[#0B5ED7] transition-colors"
            onClick={() => navigate(path)}
          >
            <div className="w-10 h-10 rounded-full bg-blue-100 text-[#0B5ED7] flex items-center justify-center mb-3">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 mb-1">{lang === 'en' ? titleEn : titleHi}</h3>
            <p className="text-sm text-slate-500">{lang === 'en' ? descEn : descHi}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
