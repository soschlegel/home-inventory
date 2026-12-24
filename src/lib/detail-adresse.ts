/** Adresse derselben Liste mit geöffnetem Eintrag (`id`) oder ohne (`null`); Filter und Sortierung bleiben erhalten. */
export function mitDetail(pfad: string, suche: string, id: string | null): string {
  const parameter = new URLSearchParams(suche);
  if (id === null) parameter.delete("detail");
  else parameter.set("detail", id);
  const text = parameter.toString();
  return text ? `${pfad}?${text}` : pfad;
}
