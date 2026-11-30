import { useEffect, useState } from 'react';
import type { ServerFeatures } from '@canli-quiz/shared';
import { api } from './api';

let cached: Promise<ServerFeatures | null> | null = null;

/**
 * Sunucuda açık olan isteğe bağlı özellikler; sayfa boyunca bir kez sorulur. `enabled` false iken
 * hiç istek atılmaz (ör. kayıt formu özelliklere ihtiyaç duymaz).
 */
export function useFeatures(enabled = true): ServerFeatures | null {
  const [features, setFeatures] = useState<ServerFeatures | null>(null);
  useEffect(() => {
    if (!enabled) return;
    cached ??= api.features().catch(() => {
      cached = null; // Sunucu uyanıyorsa sonra tekrar denensin.
      return null;
    });
    let active = true;
    void cached.then((value) => {
      if (active) setFeatures(value);
    });
    return () => {
      active = false;
    };
  }, [enabled]);
  return features;
}

/** Testler için önbelleği temizler. */
export function resetFeaturesCache() {
  cached = null;
}
