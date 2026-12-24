"use client";

// Werte, die sich dieser Browser merkt (localStorage): zuletzt Benutztes, das gewählte Geschäft.

import { useMemo, useSyncExternalStore } from "react";

const EREIGNIS = "gespeichert-geaendert";
const HOECHSTENS = 8;

export function leseGespeichert(name: string): string | null {
  try {
    return window.localStorage.getItem(name);
  } catch {
    return null;
  }
}

/** Speichert oder entfernt (null) einen Wert; false, wenn der Browser es nicht zulässt. */
export function speichere(name: string, wert: string | null): boolean {
  try {
    if (wert === null) window.localStorage.removeItem(name);
    else window.localStorage.setItem(name, wert);
    window.dispatchEvent(new Event(EREIGNIS));
    return true;
  } catch {
    return false;
  }
}

/** Ruft bei jeder Änderung zurück, auch aus anderen Tabs. */
export function beobachteGespeichert(rueckruf: () => void) {
  window.addEventListener(EREIGNIS, rueckruf);
  window.addEventListener("storage", rueckruf);
  return () => {
    window.removeEventListener(EREIGNIS, rueckruf);
    window.removeEventListener("storage", rueckruf);
  };
}

/** Gespeicherter Wert; auf dem Server und beim ersten Zeichnen `anfangs`. */
export function useGespeichert(name: string, anfangs: string | null = null): string | null {
  return useSyncExternalStore(beobachteGespeichert, () => leseGespeichert(name), () => anfangs);
}

/** Liest eine gespeicherte Liste; Unbrauchbares zählt nicht. */
export function leseListe(gespeichert: string | null, gueltig: (wert: string) => boolean = Boolean): string[] {
  try {
    const wert: unknown = JSON.parse(gespeichert ?? "[]");
    return Array.isArray(wert) ? wert.filter((s): s is string => typeof s === "string" && gueltig(s)).slice(0, HOECHSTENS) : [];
  } catch {
    return [];
  }
}

export function mitNeuestem(liste: string[], wert: string): string[] {
  return [wert, ...liste.filter((o) => o !== wert)].slice(0, HOECHSTENS);
}

export function merkeZuletzt(name: string, wert: string): void {
  if (wert) speichere(name, JSON.stringify(mitNeuestem(leseListe(leseGespeichert(name)), wert)));
}

/** Zuletzt Benutztes, das neueste zuerst. */
export function useZuletzt(name: string): string[] {
  const text = useGespeichert(name);
  return useMemo(() => leseListe(text), [text]);
}
