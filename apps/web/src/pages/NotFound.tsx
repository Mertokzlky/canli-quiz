import { Link } from 'react-router';
import { StatusScreen, stageButton } from '../components/StatusScreen';
import { useAuth } from '../lib/auth';

export function NotFoundPage() {
  const { user } = useAuth();
  return (
    <StatusScreen
      icon="🧭"
      code="404"
      title="Bu sayfa bulunamadı"
      actions={
        <>
          <Link to="/" className={stageButton.primary}>
            Ana sayfaya dön
          </Link>
          {user && (
            <Link to="/panel" className={stageButton.secondary}>
              Panelim
            </Link>
          )}
        </>
      }
    >
      <p>
        Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir. Bir oyuna katılmaya çalışıyorsan
        PIN'i ana sayfadan gir.
      </p>
    </StatusScreen>
  );
}
