import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { ThemaSkript } from "@/components/rahmen/thema-skript";
import { Rueckmeldungen } from "@/components/ui/rueckmeldung";
import "./globals.css";

// Inter (SIL OFL, siehe schriften/LICENSE-Inter.txt) liegt im Repo; kein Abruf zur Laufzeit.
const inter = localFont({
  src: "./schriften/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Hausinventar", template: "%s · Hausinventar" },
  description: "Wissen, was wo im Haus liegt.",
};

export const viewport: Viewport = {
  // Bis an den Rand zeichnen; den sicheren Bereich unten berücksichtigt die untere Leiste (--rand-unten).
  viewportFit: "cover",
  // --flaeche in Hell und Dunkel (globals.css): Die Kopfzeile geht in die Leiste des Browsers über.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1816" },
  ],
};

export default async function WurzelLayout({ children }: LayoutProps<"/">) {
  // Nonce der Content-Security-Policy dieser Anfrage (src/proxy.ts). Das Lesen der Kopfzeilen macht alle Seiten dynamisch –
  // nötig, weil jede Antwort eine eigene Nonce braucht.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="de" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <ThemaSkript nonce={nonce} />
      </head>
      <body className="min-h-full font-sans text-[15px] leading-relaxed">
        {children}
        <Rueckmeldungen />
      </body>
    </html>
  );
}
