"use server";

import { redirect } from "next/navigation";
import { leseSitzungsToken, loescheSitzungsCookie } from "@/server/anmeldung/cookie";
import { beendeSitzung } from "@/server/anmeldung/sitzung";

export async function abmelden() {
  const token = await leseSitzungsToken();
  if (token) await beendeSitzung(token);
  await loescheSitzungsCookie();
  redirect("/login");
}
