import { setThemePreference, useTheme, type ThemePreference } from '../lib/theme';

/** Üst menüdeki tek tıkla açık/koyu tema düğmesi. */
export function ThemeToggle() {
  const { dark } = useTheme();
  const label = dark ? 'Açık temaya geç' : 'Koyu temaya geç';
  return (
    <button
      type="button"
      onClick={() => setThemePreference(dark ? 'light' : 'dark')}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 place-items-center rounded-xl text-lg pointer-coarse:h-11 pointer-coarse:w-11 text-slate-600 transition hover:bg-slate-100"
    >
      <span aria-hidden>{dark ? '☀️' : '🌙'}</span>
    </button>
  );
}

const OPTIONS: { value: ThemePreference; icon: string; label: string; hint: string }[] = [
  { value: 'system', icon: '🖥️', label: 'Sistem', hint: 'Cihazın ayarına uyar' },
  { value: 'light', icon: '☀️', label: 'Açık', hint: 'Her zaman açık' },
  { value: 'dark', icon: '🌙', label: 'Koyu', hint: 'Her zaman koyu' },
];

/** Hesap sayfasındaki üç seçenekli tema seçimi. */
export function ThemeChooser() {
  const { preference } = useTheme();
  return (
    <fieldset className="grid gap-2 sm:grid-cols-3">
      <legend className="sr-only">Tema</legend>
      {OPTIONS.map((option) => {
        const selected = option.value === preference;
        return (
          <label
            key={option.value}
            className={`flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500 ${selected ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-slate-200 hover:bg-slate-50'}`}
          >
            <input
              type="radio"
              name="theme"
              className="sr-only"
              checked={selected}
              onChange={() => setThemePreference(option.value)}
            />
            <span aria-hidden className="text-2xl">
              {option.icon}
            </span>
            <span className="flex flex-col">
              <span className="font-semibold text-slate-900">{option.label}</span>
              <span className="text-xs text-slate-500">{option.hint}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
