import { vereisGebruiker } from "@/lib/auth";

import SchrijvenFormulier from "./SchrijvenFormulier";

const jaarInBelgie = new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", year: "numeric" });

export default async function OpstellenSchrijvenPagina() {
  await vereisGebruiker();
  return <SchrijvenFormulier jaar={jaarInBelgie.format(new Date())} />;
}
