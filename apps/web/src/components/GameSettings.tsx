import { DEFAULT_GAME_SETTINGS, gameSettingsSchema, type GameSettings } from '@canli-quiz/shared';

const STORAGE_KEY = 'canli-quiz:oyun-ayarlari';

/** Son oyunda lobide seçilen ayarlar; yeni oyun bunlarla açılır. */
export function savedGameSettings(): GameSettings {
  try {
    const saved = gameSettingsSchema.safeParse(
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'),
    );
    if (saved.success) return saved.data;
  } catch {
    // Depolama kapalı ya da kayıt bozuk: varsayılan ayarlar.
  }
  return DEFAULT_GAME_SETTINGS;
}

export function rememberGameSettings(settings: GameSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Gizli sekmede depolama kapalı olabilir; seçim sadece bu oyunda geçerli olur.
  }
}

const OPTIONS: { key: keyof GameSettings; label: string; hint: string }[] = [
  {
    key: 'shuffleQuestions',
    label: 'Soruları karıştır',
    hint: 'Sorular her oyunda farklı sırayla gelir',
  },
  {
    key: 'shuffleChoices',
    label: 'Şıkları karıştır',
    hint: 'Şıkların yeri her oyunda değişir',
  },
  {
    key: 'autoAdvance',
    label: 'Otomatik geç',
    hint: 'Cevap ve sıralamadan sonra oyun kendiliğinden devam eder',
  },
];

/** Lobideki oyun ayarları. */
export function GameSettingsPanel({
  value,
  disabled,
  onChange,
}: {
  value: GameSettings;
  disabled: boolean;
  onChange: (settings: GameSettings) => void;
}) {
  return (
    <fieldset className="border-t border-white/10 pt-4">
      <legend className="sr-only">Oyun ayarları</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden className="w-full text-sm font-semibold text-brand-200">
          Oyun ayarları
        </span>
        {OPTIONS.map(({ key, label, hint }) => (
          <label
            key={key}
            title={hint}
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ring-1 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white ${value[key] ? 'bg-amber-300 text-amber-950 ring-amber-300' : 'ring-white/25 hover:bg-white/10'}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={value[key]}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
            />
            <span aria-hidden>{value[key] ? '✓' : '○'}</span>
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Oyun sırasında otomatik geçişi durdurup yeniden başlatır (ör. bir soruyu tartışmak için). */
export function AutoAdvanceToggle({
  enabled,
  disabled,
  onToggle,
}: {
  enabled: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const label = enabled ? 'Otomatik geçişi durdur' : 'Otomatik geçişi başlat';
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex h-9 items-center gap-1.5 rounded-xl px-2.5 font-semibold ring-1 transition disabled:opacity-60 ${enabled ? 'bg-amber-300 text-amber-950 ring-amber-300 hover:bg-amber-200' : 'bg-white/10 ring-white/15 hover:bg-white/20'}`}
    >
      <span aria-hidden>{enabled ? '⏸' : '▶'}</span>
      <span className="hidden sm:inline">Otomatik</span>
    </button>
  );
}
