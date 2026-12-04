export function formatteerRrn(invoer: string): string {
  const cijfers = invoer.replace(/[^0-9]/g, "");
  return [
    [cijfers.slice(0, 2), cijfers.slice(2, 4), cijfers.slice(4, 6)].filter(Boolean).join("."),
    [cijfers.slice(6, 9), cijfers.slice(9)].filter(Boolean).join("."),
  ].filter(Boolean).join("-");
}

export function normaliseerRrn(invoer: string): string | null {
  if (!/^[0-9.\s-]+$/.test(invoer)) return null;
  const cijfers = invoer.replace(/[^0-9]/g, "");
  if (cijfers.length !== 11) return null;
  const basis = cijfers.slice(0, 9);
  const controle = Number(cijfers.slice(9));
  // Sinds 2000 wordt alleen voor de berekening een 2 voor de basis geplaatst.
  return [basis, `2${basis}`].some((getal) => 97 - Number(getal) % 97 === controle)
    ? cijfers
    : null;
}
