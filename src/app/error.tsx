"use client";

import { FehlerSeite } from "@/components/ui/fehler-seite";

export default function Fehler({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="min-h-dvh">
      <FehlerSeite fehler={error} erneut={retry} />
    </main>
  );
}
