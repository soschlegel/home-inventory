"use client";

// Dateien hineinziehen und aus der Zwischenablage einfügen. Es muss niemand genau zielen: Im Detailfeld gilt das ganze Detailfeld,
// sonst die ganze Seite.

import { useEffect, useRef, useState, type RefObject } from "react";

interface Ablage {
  /** null: überall, wo keine andere zuständig ist */
  bereich: Element | null;
  nimm: (dateien: File[]) => void;
  zeigeZiel: (an: boolean) => void;
}

const ablagen: Ablage[] = [];

function zustaendig(ziel: EventTarget | null): Ablage | undefined {
  if (document.querySelector("dialog[open]")) return undefined;
  return ablagen.find((a) => ziel instanceof Node && a.bereich?.contains(ziel)) ?? ablagen.find((a) => a.bereich === null);
}

const mitDateien = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;

function hebeHervor(ablage: Ablage | undefined) {
  for (const a of ablagen) a.zeigeZiel(a === ablage);
}

function ziehen(e: DragEvent) {
  if (!mitDateien(e)) return;
  // Auch daneben: Sonst öffnete der Browser die Datei statt der App.
  e.preventDefault();
  const ablage = zustaendig(e.target);
  if (e.dataTransfer) e.dataTransfer.dropEffect = ablage ? "copy" : "none";
  hebeHervor(ablage);
}

function verlassen(e: DragEvent) {
  if (e.relatedTarget === null) hebeHervor(undefined);
}

function ablegen(e: DragEvent) {
  if (!mitDateien(e)) return;
  e.preventDefault();
  hebeHervor(undefined);
  // Ordner kommen als Einträge ohne Inhalt.
  const dateien = [...(e.dataTransfer?.items ?? [])].flatMap((eintrag) => {
    const datei = eintrag.kind === "file" && !eintrag.webkitGetAsEntry()?.isDirectory ? eintrag.getAsFile() : null;
    return datei ? [datei] : [];
  });
  if (dateien.length > 0) zustaendig(e.target)?.nimm(dateien);
}

function einfuegen(e: ClipboardEvent) {
  const dateien = [...(e.clipboardData?.files ?? [])];
  // Kopierter Text aus Office bringt oft ein Bild mit; im Eingabefeld ist dann der Text gemeint.
  const imFeld = e.target instanceof Element && e.target.closest("input, textarea");
  if (dateien.length === 0 || (imFeld && e.clipboardData?.types.includes("text/plain"))) return;
  if (document.querySelector("dialog[open]")) return;
  const ablage = ablagen.at(-1);
  if (!ablage) return;
  e.preventDefault();
  ablage.nimm(dateien);
}

const LAUSCHER = { dragover: ziehen, dragleave: verlassen, drop: ablegen, paste: einfuegen } as const;

/** Nimmt Dateien für das Element an. `true`, solange etwas darüber gezogen wird, das hier landen würde. */
export function useAblage(ref: RefObject<HTMLElement | null>, nimm: (dateien: File[]) => void, aktiv = true): boolean {
  const [ziel, setZiel] = useState(false);
  const nimmRef = useRef(nimm);
  useEffect(() => {
    nimmRef.current = nimm;
  });
  useEffect(() => {
    if (!aktiv) return;
    const ablage: Ablage = { bereich: ref.current?.closest(".detailfeld") ?? null, nimm: (d) => nimmRef.current(d), zeigeZiel: setZiel };
    if (ablagen.length === 0) for (const [name, tut] of Object.entries(LAUSCHER)) window.addEventListener(name, tut as EventListener);
    ablagen.push(ablage);
    return () => {
      ablagen.splice(ablagen.indexOf(ablage), 1);
      if (ablagen.length === 0) for (const [name, tut] of Object.entries(LAUSCHER)) window.removeEventListener(name, tut as EventListener);
    };
  }, [ref, aktiv]);
  return ziel;
}
