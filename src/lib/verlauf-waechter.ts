// Lässt offene Eingaben und die Großansicht „Zurück“ und „Vor“ des Browsers abfangen, bevor Next.js die Seite wechselt. Listener
// am Fenster laufen in der Reihenfolge ihrer Anmeldung (auch mit capture); deshalb meldet src/instrumentation-client.ts diesen
// einen vor dem Router an, und die Seiten hängen hier nur ihre Prüfung ein.

/** `true`: abgefangen, weder ältere Prüfungen noch der Router erfahren davon. */
type Pruefung = () => boolean;

const pruefungen: Pruefung[] = [];

export function starteVerlaufWaechter() {
  window.addEventListener("popstate", (e) => {
    if (pruefungen.toReversed().some((p) => p())) e.stopImmediatePropagation();
  });
}

/** Hängt eine Prüfung ein; die zuletzt eingehängte ist zuerst an der Reihe. Rückgabe hängt sie wieder aus. */
export function pruefeVerlauf(neu: Pruefung): () => void {
  pruefungen.push(neu);
  return () => {
    pruefungen.splice(pruefungen.indexOf(neu), 1);
  };
}
