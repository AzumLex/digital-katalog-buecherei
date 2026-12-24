/** Wie ein Buch als Rücken im Regal aussieht — für den Build und das Umräumen im Browser. */
import { streuwert, umschlag } from './umschlag.ts';

export interface Regalbuch {
  id: string;
  titel: string;
  autor?: string;
}

/** Klassen, Maße und Hinweistext eines Rückens; `platz` staffelt das Einräumen. */
export function ruecken(buch: Regalbuch, platz: number) {
  const wert = streuwert(buch.titel);
  const { farbe } = umschlag({ id: buch.id, sparte: '' });

  // Hoch genug für den Titel, sonst zufällig — gleich hohe Bücher sähen nach Tapete aus.
  const hoehe = Math.min(16, Math.max(11.5 + (wert % 5) * 0.7, buch.titel.length * 0.56 + 2.6));
  const breite = 2.9 + (wert % 4) * 0.35;

  return {
    klasse: `ruecken farbe-${farbe}`,
    stil: `--hoehe:${hoehe.toFixed(1)}rem;--breite:${breite.toFixed(2)}rem;--platz:${platz}`,
    hinweis: [buch.titel, buch.autor].filter(Boolean).join(' von '),
  };
}
