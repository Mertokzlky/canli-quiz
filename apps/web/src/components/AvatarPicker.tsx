import { motion } from 'motion/react';
import {
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  avatarSchema,
  randomAvatar,
  type Avatar as AvatarData,
} from '@canli-quiz/shared';
import { Avatar, AVATAR_COLOR_NAMES, AVATAR_GRADIENTS } from './Avatar';

const STORAGE_KEY = 'canli-quiz:avatar';

/** Oyuncunun son seçtiği avatar; ilk kez gelene rastgele bir öneri. */
export function initialAvatar(): AvatarData {
  try {
    const saved = avatarSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    if (saved.success) return saved.data;
  } catch {
    // Depolama kapalı ya da kayıt bozuk: yeni öneri.
  }
  return randomAvatar();
}

/** Seçilen avatarı bir sonraki oyunda hazır gelsin diye hatırlar. */
export function rememberAvatar(avatar: AvatarData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(avatar));
  } catch {
    // Gizli sekmede depolama kapalı olabilir; seçim sadece bu oyunda geçerli olur.
  }
}

/** Katılma ekranındaki avatar seçimi: üstte önizleme, altta emoji ve renk seçenekleri. */
export function AvatarPicker({
  value,
  onChange,
}: {
  value: AvatarData;
  onChange: (avatar: AvatarData) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-600">Avatarını seç</legend>
        <div className="grid grid-cols-8 gap-1.5">
          {AVATAR_EMOJIS.map((emoji) => {
            const selected = emoji === value.emoji;
            return (
              <label
                key={emoji}
                className={`grid aspect-square cursor-pointer place-items-center rounded-xl text-xl transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500 ${selected ? 'scale-110 bg-brand-100 shadow-sm ring-2 ring-brand-500' : 'bg-slate-50 hover:bg-slate-100'}`}
              >
                <input
                  type="radio"
                  name="avatar-emoji"
                  className="sr-only"
                  checked={selected}
                  onChange={() => onChange({ ...value, emoji })}
                  aria-label={`Avatar ${emoji}`}
                />
                <span aria-hidden>{emoji}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-600">Rengini seç</legend>
        <div className="grid grid-cols-10 gap-1.5">
          {AVATAR_COLORS.map((color) => {
            const selected = color === value.color;
            return (
              <label
                key={color}
                title={AVATAR_COLOR_NAMES[color]}
                className={`aspect-square w-full cursor-pointer rounded-full bg-gradient-to-br transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500 ${AVATAR_GRADIENTS[color]} ${selected ? 'scale-110 ring-[3px] ring-slate-900 ring-offset-2' : 'hover:scale-105'}`}
              >
                <input
                  type="radio"
                  name="avatar-color"
                  className="sr-only"
                  checked={selected}
                  onChange={() => onChange({ ...value, color })}
                  aria-label={AVATAR_COLOR_NAMES[color]}
                />
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

/** Seçim değiştikçe hafifçe zıplayan büyük önizleme. */
export function AvatarPreview({ avatar }: { avatar: AvatarData }) {
  return (
    <motion.div
      key={`${avatar.emoji}-${avatar.color}`}
      initial={{ scale: 0.85, rotate: -6 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 400, damping: 14 }}
    >
      <Avatar avatar={avatar} size="xl" className="shadow-lg ring-4 ring-white" />
    </motion.div>
  );
}
