/** The next thing worth saving for: the cheapest flame or hero this child does not have yet. */
import { AVATARS, type AvatarDef } from "@/lib/avatars";
import type { ChildProfile, Language } from "@/lib/types";
import { SKINS, SKIN_PREFIX, type SkinId } from "@/shyrak/drawShyrak";
import { SHYRAK_COPY } from "@/shyrak/copy";

export type Goal = { name: string; price: number } & ({ skin: SkinId; hero?: undefined } | { hero: AvatarDef; skin?: undefined });

const FLAME: Record<Language, string> = { ru: " пламя", kk: " жалын", en: " flame" };

export function nextGoal(profile: Pick<ChildProfile, "unlockedAvatars">, language: Language): Goal | null {
  const owned = new Set(profile.unlockedAvatars ?? []);
  const goals: Goal[] = [
    ...SKINS.filter(s => s.price > 0 && !owned.has(SKIN_PREFIX + s.id)).map(s => ({ name: SHYRAK_COPY[language].skins[s.id] + FLAME[language], price: s.price, skin: s.id })),
    ...AVATARS.filter(a => !a.tournamentOnly && !owned.has(a.id)).map(a => ({ name: a.name[language] ?? a.name.ru, price: a.price, hero: a })),
  ];
  return goals.sort((a, b) => a.price - b.price)[0] ?? null;
}
