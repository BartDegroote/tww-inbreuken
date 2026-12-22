import { vereisGebruiker } from "@/lib/auth";

import SchrijvenFormulier from "./SchrijvenFormulier";

export default async function OpstellenSchrijvenPagina() {
  await vereisGebruiker();
  return <SchrijvenFormulier />;
}
