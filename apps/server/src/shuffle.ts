/** Listeyi değiştirmeden karıştırılmış bir kopyasını döner (Fisher-Yates). */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** Şıkları karıştırır; "Doğru / Yanlış" sorularında alışılmış sıra korunur. */
export function shuffleChoices<T extends { text: string }>(
  choices: readonly T[],
  random: () => number,
): T[] {
  const isTrueFalse =
    choices.length === 2 && choices[0]!.text === 'Doğru' && choices[1]!.text === 'Yanlış';
  return isTrueFalse ? [...choices] : shuffle(choices, random);
}
