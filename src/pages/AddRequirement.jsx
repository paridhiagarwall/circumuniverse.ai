import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import { Upload, CheckCircle2 } from 'lucide-react';

export default function AddRequirement() {
  const { lang, t } = useLang();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  
  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState('1');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!desc.trim()) return;
    
    addToCart({
      id: 'custom-' + Date.now(),
      type: 'custom',
      name: desc,
      qty: parseInt(qty) || 1,
      price: 0
    });
    
    setSubmitted(true);
    setTimeout(() => {
      navigate('/cart');
    }, 1500);
  };

  if (submitted) {
    return (
      <div className="animate-fade-in flex-col items-center justify-center" style={{ height: '70vh', textAlign: 'center' }}>
        <CheckCircle2 size={80} color="var(--success-color)" style={{ marginBottom: '24px' }} />
        <h2>{lang === 'en' ? 'Added successfully!' : 'सफलतापूर्वक जुड़ गया!'}</h2>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <h1 className="mb-4">{t('customRequirement')}</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
        {t('tellUsWhatYouNeed')}
      </p>

      <form onSubmit={handleSubmit}>
        <Input 
          label={lang === 'en' ? 'Product Description / Name' : 'उत्पाद का नाम / विवरण'} 
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder={lang === 'en' ? 'E.g., 200 bags of Ambuja Cement' : 'उदाहरण: 200 बोरी अंबुजा सीमेंट'}
          multiline
          required
        />
        
        <Input 
          type="number"
          label={lang === 'en' ? 'Estimated Quantity' : 'अनुमानित मात्रा'} 
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          required
        />
        
        <div style={{ marginBottom: '32px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
            {t('uploadImage')}
          </label>
          <div style={{ 
            border: '2px dashed var(--border-color)', 
            borderRadius: 'var(--radius-lg)', 
            padding: '32px', 
            textAlign: 'center',
            backgroundColor: 'var(--surface-color)',
            color: 'var(--text-muted)',
            cursor: 'pointer'
          }}>
            <Upload size={32} style={{ margin: '0 auto 12px' }} />
            <p>{lang === 'en' ? 'Tap to upload a photo of the product' : 'उत्पाद की फोटो अपलोड करने के लिए टैप करें'}</p>
          </div>
        </div>

        <Button fullWidth size="lg" type="submit">
          {t('submitRequirement')}
        </Button>
      </form>
    </div>
  );
}
