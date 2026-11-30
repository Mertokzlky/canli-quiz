import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppLayout, RequireAuth } from './components/Layout';
import { ServerWakeBanner } from './components/ServerWakeBanner';
import { Spinner } from './components/ui';
import { AuthProvider } from './lib/auth';
import { HomePage } from './pages/Home';

// Sayfalar ayrı parçalar halinde, ihtiyaç duyulunca yüklenir. Telefondan katılan bir oyuncu
// editör veya panel kodunu hiç indirmez.
const AuthPage = lazy(() => import('./pages/Auth').then((m) => ({ default: m.AuthPage })));
const DashboardPage = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.DashboardPage })),
);
const GameHistoryPage = lazy(() =>
  import('./pages/GameHistory').then((m) => ({ default: m.GameHistoryPage })),
);
const GameHistoryDetailPage = lazy(() =>
  import('./pages/GameHistoryDetail').then((m) => ({ default: m.GameHistoryDetailPage })),
);
const HostGamePage = lazy(() =>
  import('./pages/HostGame').then((m) => ({ default: m.HostGamePage })),
);
const PlayerGamePage = lazy(() =>
  import('./pages/PlayerGame').then((m) => ({ default: m.PlayerGamePage })),
);
const QuickQuizPage = lazy(() =>
  import('./pages/QuickQuiz').then((m) => ({ default: m.QuickQuizPage })),
);
const QuizEditorPage = lazy(() =>
  import('./pages/QuizEditor').then((m) => ({ default: m.QuizEditorPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFound').then((m) => ({ default: m.NotFoundPage })),
);
const AccountPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.AccountPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPassword').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPassword').then((m) => ({ default: m.ResetPasswordPage })),
);
const PrivacyPage = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.PrivacyPage })));

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ServerWakeBanner />
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

function AppRoutes() {
  // Başka bir sayfaya geçilince hata ekranı kapanır; çöken sayfa diğerlerini kilitlemez.
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/oyun/:pin" element={<PlayerGamePage />} />
          <Route path="/giris" element={<AuthPage mode="login" />} />
          <Route path="/kayit" element={<AuthPage mode="register" />} />
          <Route path="/gizlilik" element={<PrivacyPage />} />
          <Route path="/sifremi-unuttum" element={<ForgotPasswordPage />} />
          <Route path="/sifre-sifirla" element={<ResetPasswordPage />} />
          <Route element={<AppLayout />}>
            <Route path="/panel" element={<DashboardPage />} />
            <Route path="/quiz/yeni" element={<QuizEditorPage />} />
            <Route path="/quiz/hizli" element={<QuickQuizPage />} />
            <Route path="/quiz/:id/duzenle" element={<QuizEditorPage />} />
            <Route path="/gecmis" element={<GameHistoryPage />} />
            <Route path="/gecmis/:id" element={<GameHistoryDetailPage />} />
            <Route path="/hesap" element={<AccountPage />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route path="/sunucu/:quizId" element={<HostGamePage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
