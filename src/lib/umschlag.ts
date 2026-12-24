/**
 * Der gezeichnete Umschlag eines Titels: eine Farbe und ein Bildchen.
 *
 * Echte Titelbilder gibt es im Bestand nicht, und die der Verlage sind geschützt. Eine reine
 * Textliste lädt aber niemanden zum Stöbern ein. Also bekommt jeder Titel einen Umschlag, der
 * sich aus seinen Angaben ergibt: das Bild aus dem Genre, die Farbe aus der Kennung. Dasselbe
 * Buch sieht damit überall gleich aus — in der Liste, in der Suche und auf seiner Seite.
 *
 * Läuft im Build und im Browser, wie `zeile.ts`.
 */

/** So viele Farbklassen `.farbe-0` … gibt es in `global.css`. */
const FARBEN = 8;

/** Die Namen sind die `id`s in `public/motive.svg`. */
const MOTIV_JE_GENRE: Record<string, readonly string[]> = {
  Roman: ['buch', 'tasse', 'blatt', 'haus', 'berge', 'blume', 'vogel'],
  Krimi: ['lupe', 'schluessel', 'laterne'],
  Thriller: ['blitz', 'mond'],
  Liebesroman: ['herz'],
  Familienroman: ['haus'],
  'Historischer Roman': ['burg'],
  Fantasy: ['stern'],
  'Science-Fiction': ['rakete'],
  Humor: ['lachen'],
  Erzählungen: ['feder'],
  Biografie: ['feder'],
  'Biografie / Wahre Geschichte': ['feder'],
  Hörspiel: ['note', 'kopfhoerer', 'stern'],
  Hörbuch: ['kopfhoerer'],
  Wissenshörspiel: ['lampe'],
  'mit Musik': ['note'],
};

const MOTIV_JE_SPARTE: Record<string, readonly string[]> = {
  romane: MOTIV_JE_GENRE.Roman,
  sachbuecher: ['lampe'],
  kinderbuecher: ['ballon', 'stern'],
  'kinder-sachbuecher': ['rakete', 'lampe'],
  tonies: ['note'],
  spiele: ['wuerfel'],
  cds: ['scheibe'],
};

export interface Umschlag {
  farbe: number;
  motiv: string;
}

/** Eine Zahl, die für dieselbe Kennung immer dieselbe ist. */
export function streuwert(text: string): number {
  let wert = 7;
  for (const zeichen of text) wert = (wert * 31 + zeichen.codePointAt(0)!) >>> 0;
  // Noch einmal durchmischen: Kennungen desselben Autors fangen gleich an, und ohne diesen
  // Schritt hätte eine ganze Reihe dieselbe Farbe.
  wert = Math.imul(wert ^ (wert >>> 15), 0x2c1b3c6d) >>> 0;
  return (wert ^ (wert >>> 13)) >>> 0;
}

/** Das Bild zu einem Genre — für die Schaltflächen auf der Startseite. */
export function genremotiv(genre: string, sparte: string): string {
  return (MOTIV_JE_GENRE[genre] ?? MOTIV_JE_SPARTE[sparte] ?? ['buch'])[0];
}

export function umschlag(q: { id: string; sparte: string; genres?: string[] }): Umschlag {
  const wert = streuwert(q.id);
  const motive =
    q.genres?.map((genre) => MOTIV_JE_GENRE[genre]).find(Boolean) ??
    MOTIV_JE_SPARTE[q.sparte] ??
    MOTIV_JE_GENRE.Roman;

  return { farbe: wert % FARBEN, motiv: motive[(wert >>> 5) % motive.length] };
}
