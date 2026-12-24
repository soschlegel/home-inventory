import { AlertCircle, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Deutlich sichtbare Meldung, z. B. für Konflikte und Löschsperren; nie breiter, als der Text lesbar ist. */
export function Meldung({ ton = "fehler", children, className }: { ton?: "fehler" | "hinweis"; children: ReactNode; className?: string }) {
  const Icon = ton === "fehler" ? AlertCircle : Info;
  return (
    <div
      role={ton === "fehler" ? "alert" : "status"}
      className={cn(
        "hinweisbreite flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm font-medium",
        ton === "fehler" ? "border-fehler/30 bg-fehler-weich text-fehler" : "border-akzent/20 bg-akzent-weich text-akzent-weich-text",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
