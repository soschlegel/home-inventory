import type { Rolle } from "@/server/access/regeln";

/** Personen der Test-Anmeldung. example.com ist reserviert: Niemand kann eine dieser Adressen wirklich haben. */
export const TEST_PERSONEN: Record<Rolle, { email: string; name: string }> = {
  ADMIN: { email: "test-admin@example.com", name: "Test-Admin" },
  EDITOR: { email: "test-bearbeiter@example.com", name: "Test-Bearbeiter" },
  VIEWER: { email: "test-betrachter@example.com", name: "Test-Betrachter" },
};

export function istTestPerson(adresse: string): boolean {
  return Object.values(TEST_PERSONEN).some((p) => p.email === adresse);
}
