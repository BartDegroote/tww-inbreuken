/** Weergave met behoud van eventuele voorloopnullen. Werkt ook tijdens het typen. */
export function formatteerKboNummer(waarde: string): string {
  const cijfers = waarde.replace(/\D/g, "").slice(0, 10);
  return [cijfers.slice(0, 4), cijfers.slice(4, 7), cijfers.slice(7, 10)].filter(Boolean).join(".");
}
