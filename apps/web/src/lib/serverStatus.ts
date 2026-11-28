/**
 * Sunucunun "uyanıyor" durumunu tutan küçük bir depo. Ücretsiz barındırmada sunucu bir süre
 * istek almayınca uyur ve ilk istek bir dakikaya kadar sürebilir; bu sırada arayüz hata yerine
 * bilgi şeridi gösterir.
 */
type Listener = () => void;

let waking = false;
const listeners = new Set<Listener>();

export const serverStatus = {
  isWaking: () => waking,
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function setServerWaking(value: boolean) {
  if (waking === value) return;
  waking = value;
  listeners.forEach((listener) => listener());
}
