/** Bezeichnungen der Zustände eines Exemplars */
export const ZUSTAENDE = { NEU: "Neu", GUT: "Gut", ABGENUTZT: "Abgenutzt", DEFEKT: "Defekt" } as const;

export const ZUSTAND_OPTIONEN = Object.entries(ZUSTAENDE).map(([wert, text]) => ({ wert, text }));
