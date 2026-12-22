function veiligBestandsdeel(waarde: string): string {
  const opgeschoond = waarde.trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\.+$/g, "");
  return opgeschoond === "inspectie" ? "" : opgeschoond.trim();
}

export function maakInspectieBestandsstam({ flow, onderneming, productnummer }: {
  flow?: string;
  onderneming: string;
  productnummer: string;
}) {
  return [
    veiligBestandsdeel((flow ?? "").replaceAll("/", " ")),
    productnummer,
    veiligBestandsdeel(onderneming.toUpperCase()),
  ].filter(Boolean).join(" ");
}
