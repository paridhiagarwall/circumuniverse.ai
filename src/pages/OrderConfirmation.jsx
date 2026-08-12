import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import Button from '../components/ui/Button';
import { CheckCircle2, Copy, ArrowRight } from 'lucide-react';

export default function OrderConfirmation() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  
  const orderId = 'ORD-' + Math.floor(1000 + Math.random() * 9000);

  return (
    <div className="animate-fade-in flex-col items-center justify-center" style={{ minHeight: '80vh', textAlign: 'center', paddingTop: '48px' }}>
      <div style={{ 
        width: '100px', 
        height: '100px', 
        backgroundColor: '#dcfce7', 
        borderRadius: '50%', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        margin: '0 auto 32px' 
      }}>
        <CheckCircle2 size={60} color="var(--success-color)" />
      </div>
      
      <h1 style={{ marginBottom: '16px', fontSize: '2rem' }}>{t('orderConfirmation')}</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: '1.125rem', marginBottom: '32px' }}>
        {lang === 'en' 
          ? 'Thank you! Your requirements have been submitted.' 
          : 'धन्यवाद! आपकी ज़रूरतें जमा कर दी गई हैं।'}
      </p>

      <div style={{ 
        backgroundColor: 'var(--surface-color)', 
        padding: '24px', 
        borderRadius: 'var(--radius-lg)', 
        border: '1px dashed var(--border-color)',
        marginBottom: '48px',
        width: '100%'
      }}>
        <p style={{ color: 'var(--text-muted)', marginBottom: '8px' }}>{t('orderId')}</p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
          <h2 style={{ fontSize: '1.5rem', letterSpacing: '2px' }}>{orderId}</h2>
          <button style={{ color: 'var(--primary-color)' }}><Copy size={20} /></button>
        </div>
        
        <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--border-color)' }}>
          <span style={{ display: 'inline-block', backgroundColor: '#fef3c7', color: '#d97706', padding: '6px 12px', borderRadius: 'var(--radius-full)', fontWeight: 'bold', fontSize: '0.875rem' }}>
            {t('paymentPending')}
          </span>
          <p style={{ marginTop: '12px', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            {lang === 'en' 
              ? 'Our agent will contact you shortly to confirm the advance payment.' 
              : 'हमारे एजेंट जल्द ही आपसे संपर्क कर अग्रिम भुगतान (Advance) की पुष्टि करेंगे।'}
          </p>
        </div>
      </div>

      <Button fullWidth size="lg" icon={ArrowRight} onClick={() => navigate('/orders')}>
        {t('orders')}
      </Button>
    </div>
  );
}
