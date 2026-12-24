/**
 * Liest die Antwort der Deutschen Nationalbibliothek.
 *
 * Die Schnittstelle (SRU) antwortet mit MARC21 in XML. Gebraucht werden daraus acht
 * Felder; dafür reichen ein paar reguläre Ausdrücke, und das Projekt spart sich einen
 * XML-Auswerter als Abhängigkeit. Einen `DOMParser` gibt es in der Serverumgebung nicht.
 *
 * Kein Netzzugriff in dieser Datei: Sie bekommt Text und gibt Angaben zurück. Damit lässt
 * sie sich in `scripts/isbntest.mjs` prüfen, ohne den Dienst zu fragen.
 */

/** Was sich aus einem Datensatz lesen lässt — noch ungeprüft, alles Text. */
export interface DnbAngaben {
  titel?: string;
  untertitel?: string;
  /** Ansetzungsform „Beer, Alex“ — die DNB trennt Nach- und Vornamen selbst. */
  personen: string[];
  verlag?: string;
  ort?: string;
  jahr?: string;
  seiten?: string;
  /** Dreibuchstabiger Code, zum Beispiel „ger“. */
  sprache?: string;
}

interface Marcfeld {
  nummer: string;
  unterfelder: Array<[code: string, wert: string]>;
}

const ENTITAETEN: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * Säubert einen Wert.
 *
 * Zwei Eigenheiten der DNB: Artikel, die beim Sortieren nicht zählen, stehen zwischen zwei
 * unsichtbaren Steuerzeichen (U+0098 und U+009C), und Umlaute kommen als Buchstabe plus
 * Trema. Beides sähe man im Formular nicht — die Suche fände den Titel danach trotzdem nicht.
 */
function saeubere(roh: string): string {
  return roh
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, zahl: string) => String.fromCodePoint(Number(zahl)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITAETEN[name]!)
    .replace(/[\u0080-\u009f]/g, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

function leseFelder(datensatz: string): Marcfeld[] {
  const felder: Marcfeld[] = [];

  for (const [, kopf, rumpf] of datensatz.matchAll(
    /<(?:\w+:)?datafield\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?datafield>/g,
  )) {
    const nummer = /\btag="(\d{3})"/.exec(kopf!)?.[1];
    if (!nummer) continue;

    const unterfelder = [
      ...rumpf!.matchAll(/<(?:\w+:)?subfield\b[^>]*\bcode="(.)"[^>]*>([\s\S]*?)<\/(?:\w+:)?subfield>/g),
    ].map(([, code, wert]): [string, string] => [code!, saeubere(wert!)]);

    felder.push({ nummer, unterfelder });
  }

  return felder;
}

/** Nur wer das Werk verfasst hat — Übersetzerinnen und Sprecher sind keine Autoren. */
function istVerfasser(feld: Marcfeld): boolean {
  return feld.unterfelder.some(([code, wert]) => code === '4' && wert === 'aut');
}

const gross = (text: string | undefined): string | undefined =>
  text && text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Macht aus der Antwort Angaben — `null`, wenn kein Datensatz mit Titel dabei ist.
 *
 * Zu einer ISBN kann es mehrere Datensätze geben. Genommen wird der erste mit einem Titel;
 * die Oberfläche sagt ohnehin, dass die Angaben durchzusehen sind.
 */
export function ausMarcXml(xml: string): DnbAngaben | null {
  for (const [datensatz] of xml.matchAll(/<(?:\w+:)?recordData>[\s\S]*?<\/(?:\w+:)?recordData>/g)) {
    const felder = leseFelder(datensatz);
    const wert = (nummer: string, code: string): string | undefined => {
      for (const feld of felder) {
        if (feld.nummer !== nummer) continue;
        const treffer = feld.unterfelder.find(([c, w]) => c === code && w !== '');
        if (treffer) return treffer[1];
      }
      return undefined;
    };

    const titel = wert('245', 'a');
    if (!titel) continue;

    const personen = felder
      .filter((feld) => feld.nummer === '100' || (feld.nummer === '700' && istVerfasser(feld)))
      .map((feld) => feld.unterfelder.find(([code]) => code === 'a')?.[1])
      .filter((name): name is string => Boolean(name));

    return {
      titel: gross(titel),
      // „ein Fall für …“ — die DNB schreibt Untertitel klein weiter, der Katalog nicht.
      // Mehrere Zusätze trennt die DNB mit „ : “ oder „ ; “, der Katalog mit einem Punkt.
      untertitel: wert('245', 'b')?.split(/ [:;] /).map(gross).join('. '),
      personen: [...new Set(personen)],
      verlag: wert('264', 'b'),
      ort: wert('264', 'a'),
      jahr: wert('264', 'c'),
      seiten: /(\d+)\s*(?:ungezählte\s+)?(?:Seiten|S\.)/.exec(wert('300', 'a') ?? '')?.[1],
      sprache: wert('041', 'a'),
    };
  }

  return null;
}
