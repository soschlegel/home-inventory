import { describe, expect, it } from "vitest";
import { datenbankName, testAnmeldungErlaubt } from "./test-schalter";

const url = (name: string) => `postgresql://inventar:inventar@localhost:5435/${name}?schema=public`;

describe("datenbankName", () => {
  it("liest den Namen aus der URL", () => {
    expect(datenbankName(url("inventar_dev"))).toBe("inventar_dev");
  });

  it("liefert null bei fehlender oder kaputter URL", () => {
    expect(datenbankName(undefined)).toBeNull();
    expect(datenbankName("keine url")).toBeNull();
    expect(datenbankName("postgresql://localhost:5432")).toBeNull();
  });
});

describe("testAnmeldungErlaubt", () => {
  it.each(["inventar_dev", "inventar_test", "inventar_paket_e2e"])("erlaubt außerhalb von production mit %s", (name) => {
    expect(testAnmeldungErlaubt("development", url(name))).toBe(true);
    expect(testAnmeldungErlaubt("test", url(name))).toBe(true);
  });

  it.each(["inventar_dev", "inventar_test", "inventar_e2e", "inventar"])("lehnt in production immer ab, auch mit %s", (name) => {
    expect(testAnmeldungErlaubt("production", url(name))).toBe(false);
  });

  it.each(["inventar", "inventar_prod", "inventar_dev_kopie", "dev", "inventar-dev", "inventar_DEV"])("lehnt Datenbank %s ab", (name) => {
    expect(testAnmeldungErlaubt("development", url(name))).toBe(false);
  });

  it("lehnt ohne DATABASE_URL ab", () => {
    expect(testAnmeldungErlaubt("development", undefined)).toBe(false);
  });
});
