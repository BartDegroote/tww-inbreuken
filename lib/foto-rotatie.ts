export type FotoRotatie = 0 | 1 | 2 | 3;

export function geldigeFotoRotatie(waarde: unknown): waarde is FotoRotatie {
  return waarde === 0 || waarde === 1 || waarde === 2 || waarde === 3;
}

export function gedraaideFotoMaat(breedte: number, hoogte: number, kwartslagen: number) {
  return kwartslagen % 2 === 0 ? { breedte, hoogte } : { breedte: hoogte, hoogte: breedte };
}

export function draaiFotoPunt({ x, y }: { x: number; y: number }, breedte: number, hoogte: number, rechts: boolean) {
  return rechts ? { x: hoogte - y, y: x } : { x: y, y: breedte - x };
}

// PDF-coördinaten beginnen linksonder en draaien tegen de wijzers in.
export function fotoPdfPlaats(x: number, y: number, breedte: number, hoogte: number, rotatie: FotoRotatie) {
  const origineel = gedraaideFotoMaat(breedte, hoogte, rotatie);
  return {
    x: x + (rotatie === 2 || rotatie === 3 ? breedte : 0),
    y: y + (rotatie === 1 || rotatie === 2 ? hoogte : 0),
    width: origineel.breedte, height: origineel.hoogte, hoek: -90 * rotatie,
  };
}
