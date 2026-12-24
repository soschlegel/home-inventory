// „Suchen“ in der unteren Leiste und die Taste „/“ setzen den Fokus ins Suchfeld der Startseite, auch von anderen Seiten aus.

const EREIGNIS = "such-fokus";
let gewuenscht = false;

export function wuenscheSuchFokus(): void {
  gewuenscht = true;
  window.dispatchEvent(new Event(EREIGNIS));
}

/** Für das Suchfeld: ruft `fokus` bei jedem Wunsch auf, auch bei einem, der vor dem Einhängen kam. */
export function beiSuchFokus(fokus: () => void): () => void {
  const pruefe = () => {
    if (!gewuenscht) return;
    gewuenscht = false;
    fokus();
  };
  pruefe();
  window.addEventListener(EREIGNIS, pruefe);
  return () => window.removeEventListener(EREIGNIS, pruefe);
}
