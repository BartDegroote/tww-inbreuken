import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

import { bepaalFotoInvoegplek, doelFotoVoorInvoegplek, type FotoInvoegplek } from "@/lib/afstapping-foto-invoegplek";

type Sleepgebaar = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  actief: boolean;
  actieBalk: Element | null;
  scrollGebied: HTMLElement | null;
  vasteKop: HTMLElement | null;
};

function onderrand(sleep: Sleepgebaar) {
  return Math.min(window.innerHeight, sleep.actieBalk?.getBoundingClientRect().top ?? window.innerHeight,
    sleep.scrollGebied?.getBoundingClientRect().bottom ?? window.innerHeight);
}

function bovenrand(sleep: Sleepgebaar) {
  return Math.max(0, sleep.scrollGebied?.getBoundingClientRect().top ?? 0, sleep.vasteKop?.getBoundingClientRect().bottom ?? 0);
}

function zelfdePlek(a: FotoInvoegplek | null, b: FotoInvoegplek | null) {
  return a === b || (a && b && a.positie === b.positie && a.richting === b.richting &&
    a.x === b.x && a.y === b.y && a.lengte === b.lengte);
}

export function useFotoSlepen(rasterRef: RefObject<HTMLOListElement | null>, onVerplaats: (id: string, doel: string) => void) {
  const [sleepbeeld, setSleepbeeld] = useState<{ id: string; plek: FotoInvoegplek | null } | null>(null);
  const gebaar = useRef<Sleepgebaar | null>(null);
  const frame = useRef(0);
  const gesleept = useRef(false);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function meetPlek(sleep: Sleepgebaar) {
    const raster = rasterRef.current;
    const grens = onderrand(sleep);
    if (!raster || sleep.y < bovenrand(sleep) || sleep.y >= grens) return null;
    const kaarten = Array.from(raster.querySelectorAll<HTMLElement>("[data-dossierfoto-id]"));
    const plek = bepaalFotoInvoegplek(
      raster.getBoundingClientRect(), kaarten.map((kaart) => kaart.getBoundingClientRect()), sleep.x, sleep.y,
    );
    return plek ? { plek, kaarten } : null;
  }

  function toonPlek(sleep: Sleepgebaar) {
    const plek = meetPlek(sleep)?.plek ?? null;
    setSleepbeeld((huidig) => huidig?.id === sleep.id && zelfdePlek(huidig.plek, plek)
      ? huidig
      : { id: sleep.id, plek });
  }

  function scrollAanRand() {
    const sleep = gebaar.current;
    if (!sleep?.actief) return;
    const rand = 64;
    const grens = onderrand(sleep);
    const bovenGrens = bovenrand(sleep);
    const boven = sleep.y < bovenGrens + rand && sleep.y >= bovenGrens;
    const onder = sleep.y > grens - rand && sleep.y < grens + 20;
    if (boven || onder) {
      const afstand = boven ? Math.max(-18, (sleep.y - bovenGrens - rand) / 4) : Math.min(18, (sleep.y - grens + rand) / 4);
      (sleep.scrollGebied ?? window).scrollBy({ top: afstand, behavior: "instant" });
      toonPlek(sleep);
    }
    frame.current = requestAnimationFrame(scrollAanRand);
  }

  function begin(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (!event.isPrimary || event.button !== 0 || gebaar.current) return;
    const { pointerId, clientX: x, clientY: y } = event;
    const scrollGebied = rasterRef.current?.closest<HTMLElement>("[data-inspectie-foto-scroll]") ?? null;
    gesleept.current = false;
    gebaar.current = {
      id, pointerId, startX: x, startY: y, x, y, actief: false,
      actieBalk: scrollGebied ? null : document.querySelector("[data-foto-actie-balk]"),
      scrollGebied, vasteKop: scrollGebied?.querySelector<HTMLElement>("[data-inspectie-foto-kop]") ?? null,
    };
    event.currentTarget.setPointerCapture(pointerId);
  }

  function beweeg(event: PointerEvent<HTMLButtonElement>) {
    const sleep = gebaar.current;
    if (!sleep || sleep.pointerId !== event.pointerId) return;
    sleep.x = event.clientX;
    sleep.y = event.clientY;
    if (!sleep.actief) {
      if (Math.hypot(sleep.x - sleep.startX, sleep.y - sleep.startY) < 6) return;
      sleep.actief = true;
      gesleept.current = true;
      frame.current = requestAnimationFrame(scrollAanRand);
    }
    toonPlek(sleep);
  }

  function stop(event: PointerEvent<HTMLButtonElement>, neerzetten: boolean) {
    const sleep = gebaar.current;
    if (!sleep || sleep.pointerId !== event.pointerId) return;
    gebaar.current = null;
    cancelAnimationFrame(frame.current);
    if (!sleep.actief) return;
    setSleepbeeld(null);
    if (!neerzetten) return;
    const meting = meetPlek({ ...sleep, x: event.clientX, y: event.clientY });
    if (!meting) return;
    const ids = meting.kaarten.map((kaart) => kaart.dataset.dossierfotoId ?? "");
    const doel = doelFotoVoorInvoegplek(ids, sleep.id, meting.plek.positie);
    if (doel) onVerplaats(sleep.id, doel);
  }

  return { sleepbeeld, begin, beweeg, stop, wasSleepgebaar: () => gesleept.current };
}
