// Geldbeträge als ganze Cent.

/** Liest „12“, „12,5“, „12.50“ oder „1.234,50 €“; null, wenn es kein Betrag ab 0 ist. */
export function leseCent(eingabe: string): number | null {
  let text = eingabe.replace(/[\s€]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) text = text.replaceAll(".", "");
  const treffer = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text);
  return treffer ? Number(treffer[1]) * 100 + Number((treffer[2] ?? "").padEnd(2, "0")) : null;
}

/** „129,00 €“ */
export function zeigeCent(cent: number): string {
  return `${centFuerEingabe(cent).replace(/\B(?=(\d{3})+,)/g, ".")}\u00a0€`;
}

/** „129,00“ */
export function centFuerEingabe(cent: number): string {
  return `${Math.floor(cent / 100)},${String(cent % 100).padStart(2, "0")}`;
}
