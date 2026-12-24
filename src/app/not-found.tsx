import type { Metadata } from "next";
import { NichtGefunden } from "@/components/ui/nicht-gefunden";

export const metadata: Metadata = { title: "Nicht gefunden" };

export default function NichtGefundenSeite() {
  return (
    <main className="min-h-dvh">
      <NichtGefunden />
    </main>
  );
}
