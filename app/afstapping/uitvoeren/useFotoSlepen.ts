import { useEffect, useRef, useState, type PointerEvent } from "react";

type Sleepgebaar = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  actief: boolean;
  doel: string | null;
};

function zoekDoel(x: number, y: number) {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-dossierfoto-id]")?.dataset.dossierfotoId ?? null;
}

export function useFotoSlepen(onVerplaats: (id: string, doel: string) => void) {
  const [sleepbeeld, setSleepbeeld] = useState<{ id: string; doel: string | null } | null>(null);
  const gebaar = useRef<Sleepgebaar | null>(null);
  const frame = useRef(0);
  const gesleept = useRef(false);
  const onderrand = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function toonDoel(sleep: Sleepgebaar, doel: string | null) {
    if (sleep.doel === doel) return;
    sleep.doel = doel;
    setSleepbeeld({ id: sleep.id, doel });
  }

  function scrollAanRand() {
    const sleep = gebaar.current;
    if (!sleep?.actief) return;
    const rand = 64;
    const boven = sleep.y < rand && sleep.y >= 0;
    const onder = sleep.y > onderrand.current - rand && sleep.y < onderrand.current + 20;
    if (boven || onder) {
      const afstand = boven ? Math.max(-18, (sleep.y - rand) / 4) : Math.min(18, (sleep.y - onderrand.current + rand) / 4);
      window.scrollBy({ top: afstand, behavior: "instant" });
      toonDoel(sleep, zoekDoel(sleep.x, Math.min(sleep.y, onderrand.current - 1)));
    }
    frame.current = requestAnimationFrame(scrollAanRand);
  }

  function begin(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (!event.isPrimary || event.button !== 0 || gebaar.current) return;
    const { pointerId, clientX: x, clientY: y } = event;
    gesleept.current = false;
    onderrand.current = document.querySelector("[data-afstapping-acties]")?.getBoundingClientRect().top ?? window.innerHeight;
    onderrand.current = Math.min(onderrand.current, window.innerHeight);
    gebaar.current = { id, pointerId, startX: x, startY: y, x, y, actief: false, doel: id };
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
      setSleepbeeld({ id: sleep.id, doel: sleep.id });
      frame.current = requestAnimationFrame(scrollAanRand);
    }
    toonDoel(sleep, zoekDoel(sleep.x, Math.min(sleep.y, onderrand.current - 1)));
  }

  function stop(event: PointerEvent<HTMLButtonElement>, neerzetten: boolean) {
    const sleep = gebaar.current;
    if (!sleep || sleep.pointerId !== event.pointerId) return;
    gebaar.current = null;
    cancelAnimationFrame(frame.current);
    if (!sleep.actief) return;
    setSleepbeeld(null);
    if (!neerzetten || event.clientY < 0 || event.clientY > onderrand.current + 20) return;
    const doel = zoekDoel(event.clientX, Math.min(event.clientY, onderrand.current - 1));
    if (doel && doel !== sleep.id) onVerplaats(sleep.id, doel);
  }

  return { sleepbeeld, begin, beweeg, stop, wasSleepgebaar: () => gesleept.current };
}
