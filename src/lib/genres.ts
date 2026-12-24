/**
 * Die Genres zum Antippen im Formular der Verwaltung.
 *
 * Im Feld `genres` stehen freie Wörter, und das bleibt so. Ohne Vorschläge entstünden aber
 * mit der Zeit „Krimi“, „Krimis“ und „Kriminalroman“ nebeneinander — im Katalog wären das
 * drei Filter für dieselbe Sache. Angeboten wird deshalb zuerst, was es in der Sparte schon
 * gibt; die Listen hier helfen nur dort, wo noch wenig oder nichts eingetragen ist.
 *
 * Nur `import type` aus `daten.ts`: Das Modul läuft auch im Test.
 */
import type { Sparte } from './daten.ts';

const ANFANGSLISTEN: Record<Sparte, readonly string[]> = {
  romane: [
    'Roman', 'Krimi', 'Thriller', 'Historischer Roman', 'Liebesroman', 'Familienroman',
    'Fantasy', 'Science-Fiction', 'Humor', 'Erzählungen', 'Biografie / Wahre Geschichte',
  ],
  sachbuecher: [
    'Kochen & Backen', 'Garten & Natur', 'Gesundheit', 'Reise', 'Geschichte', 'Biografie',
    'Basteln & Handarbeit', 'Ratgeber', 'Kunst & Musik', 'Sport',
  ],
  kinderbuecher: [
    'Bilderbuch', 'Vorlesebuch', 'Erstlesebuch', 'Abenteuer', 'Tiere', 'Fantasy', 'Krimi',
    'Märchen', 'Freundschaft', 'Humor',
  ],
  'kinder-sachbuecher': [
    'Tiere', 'Natur', 'Technik & Fahrzeuge', 'Weltall', 'Geschichte', 'Körper', 'Basteln',
    'Experimente',
  ],
  tonies: ['Hörspiel', 'Hörbuch', 'mit Musik', 'Wissenshörspiel'],
  spiele: [
    'Brettspiel', 'Kartenspiel', 'Würfelspiel', 'Familienspiel', 'Kinderspiel', 'Lernspiel',
    'Strategiespiel', 'Partyspiel',
  ],
  cds: ['Hörspiel', 'Hörbuch', 'Musik', 'Kinderlieder'],
};

/** Die Vorschläge einer Sparte: Vorhandenes nach Häufigkeit, dahinter die Anfangsliste. */
export function genrevorschlaege(
  sparte: Sparte,
  medien: ReadonlyArray<{ sparte: Sparte; genres?: string[] }>,
): string[] {
  const zaehler = new Map<string, number>();
  for (const medium of medien) {
    if (medium.sparte !== sparte) continue;
    for (const genre of medium.genres ?? []) zaehler.set(genre, (zaehler.get(genre) ?? 0) + 1);
  }

  const vorhanden = [...zaehler].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);
  return [...new Set([...vorhanden, ...ANFANGSLISTEN[sparte]])];
}
