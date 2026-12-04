"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { maakAfstapping } from "@/app/afstapping/actions";
import AppBalk from "@/app/componenten/AppBalk";

function vandaagInBelgie(): string {
  const delen = new Intl.DateTimeFormat("nl-BE", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const waarde = (type: Intl.DateTimeFormatPartTypes) =>
    delen.find((deel) => deel.type === type)?.value ?? "";
  return `${waarde("year")}-${waarde("month")}-${waarde("day")}`;
}

const VANDAAG = vandaagInBelgie();
const HUIDIG_JAAR = VANDAAG.slice(0, 4);

export default function NieuweAfstapping() {
  const router = useRouter();
  const [onderneming, setOnderneming] = useState("");
  const [adres, setAdres] = useState("");
  const [afstappingsdatum, setAfstappingsdatum] = useState(VANDAAG);
  const [flowJaar, setFlowJaar] = useState(HUIDIG_JAAR);
  const [flowNummer, setFlowNummer] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  async function startAfstapping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBezig(true);
    setFout("");
    try {
      const id = await maakAfstapping({
        onderneming,
        adres,
        afstappingsdatum,
        flow: `02/${flowJaar}/${flowNummer}`,
      });
      router.push(`/afstapping/uitvoeren?id=${id}`);
    } catch (error) {
      setFout(error instanceof Error ? error.message : "De afstapping kon niet worden aangemaakt.");
      setBezig(false);
    }
  }

  const invoerClass = "mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100";

  return (
    <main className="tww-canvas min-h-screen">
      <div className="mx-auto max-w-3xl px-4 pb-8 pt-6 sm:px-6">
        <AppBalk />
        <section className="mt-5 rounded-2xl border border-white bg-white/95 p-5 shadow-[0_14px_45px_rgba(15,23,42,0.07)] sm:p-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">Nieuwe afstapping</h1>
          <p className="mt-2 text-slate-600">Vul de algemene gegevens van de afstapping in.</p>

          <form onSubmit={startAfstapping} className="mt-8 space-y-6">
            <label className="block text-sm font-medium text-slate-700">
              Onderneming
              <input value={onderneming} onChange={(event) => setOnderneming(event.target.value)} required maxLength={200} className={invoerClass} />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Adres
              <input value={adres} onChange={(event) => setAdres(event.target.value)} required maxLength={300} className={invoerClass} />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Datum afstapping
              <input type="date" value={afstappingsdatum} onChange={(event) => setAfstappingsdatum(event.target.value)} required className={invoerClass} />
            </label>
            <div>
              <span className="block text-sm font-medium text-slate-700">Flow</span>
              <div className="mt-2 flex items-center gap-2">
                <span className="flex min-h-12 items-center rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 font-semibold text-slate-700">02</span>
                <span className="text-slate-500">/</span>
                <input aria-label="Jaar" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={flowJaar} onChange={(event) => setFlowJaar(event.target.value.replace(/\D/g, ""))} required className="min-h-12 w-24 rounded-xl border border-slate-300 px-3 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />
                <span className="text-slate-500">/</span>
                <input aria-label="Flownummer" inputMode="numeric" pattern="[0-9]+" value={flowNummer} onChange={(event) => setFlowNummer(event.target.value.replace(/\D/g, ""))} required placeholder="123" className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />
              </div>
            </div>

            {fout && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{fout}</p>}
            <button type="submit" disabled={bezig} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-700 to-blue-800 px-6 py-3 font-bold text-white shadow-[0_10px_25px_rgba(29,78,216,0.18)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60">
              {bezig ? "Afstapping wordt aangemaakt..." : "Afstapping starten"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
