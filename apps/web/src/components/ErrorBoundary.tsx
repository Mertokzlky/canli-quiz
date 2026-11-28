import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StatusScreen, stageButton } from './StatusScreen';

/**
 * Yeni bir sürüm yayınlanınca eski sürümün sayfa parçaları sunucudan kalkar; açık kalmış bir
 * sekme o parçayı istediğinde bu hatalardan biri gelir. Yenilemek yeni sürümü yükler.
 */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Importing a module script failed|Unable to preload|Loading chunk/i.test(
    message,
  );
}

interface Props {
  children: ReactNode;
  /** Değişince (ör. sayfa adresi) hata ekranı kapanır ve içerik yeniden denenir. */
  resetKey?: string;
}

interface State {
  error: unknown;
  resetKey?: string;
}

/** Bir sayfa çökerse beyaz ekran yerine anlaşılır bir hata ekranı gösterir. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error('Bilinmeyen hata') };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Sayfa hatası:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const updated = isChunkLoadError(error);
    return (
      <StatusScreen
        icon={updated ? '✨' : '🛠️'}
        title={updated ? 'Site güncellendi' : 'Bir şeyler ters gitti'}
        actions={
          <>
            <button
              type="button"
              className={stageButton.primary}
              onClick={() => window.location.reload()}
            >
              Sayfayı yenile
            </button>
            <a href="/" className={stageButton.secondary}>
              Ana sayfa
            </a>
          </>
        }
      >
        <p>
          {updated
            ? 'Bu sırada sitenin yeni bir sürümü yayınlandı. Sayfayı yenileyince kaldığın yerden devam edebilirsin.'
            : 'Bu sayfa beklenmedik bir hatayla karşılaştı. Sayfayı yenilemek çoğu zaman sorunu çözer; bir oyundaysan yeniledikten sonra kaldığın yere dönersin.'}
        </p>
      </StatusScreen>
    );
  }
}
