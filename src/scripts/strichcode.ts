/**
 * Liest den Strichcode auf der Buchrückseite mit der Kamera.
 *
 * Der Strichcode **ist** die ISBN — wer ihn abfilmt, tippt dreizehn Ziffern nicht ab und
 * vertippt sich nicht. Das Bild verlässt das Gerät dabei nie: Ausgewertet wird im Browser.
 *
 * **Warum eine Abhängigkeit (`zxing-wasm`):** Der eingebaute `BarcodeDetector` fehlt in
 * Safari und damit auf jedem iPhone. Ein selbst geschriebener Leser käme mit schiefen und
 * unscharfen Bildern nicht zurecht, und genau die liefert eine Hand mit Buch. Geladen wird
 * das Paket erst beim Druck auf den Knopf, vom eigenen Server und nur in der Verwaltung.
 */
import { istIsbn } from '../lib/isbn.ts';

/** Pause zwischen zwei Leseversuchen — flüssig genug, ohne das Handy zu wärmen. */
const PAUSE_MS = 120;

/** Ein Strichcode ist nur dann eine ISBN, wenn er mit dem Buchhandelspräfix anfängt. */
export function istBuchcode(text: string): boolean {
  return /^97[89]\d{10}$/.test(text) && istIsbn(text);
}

/** Lädt den Leser. Getrennt, damit das Laden schon läuft, während die Kamera startet. */
async function ladeLeser() {
  const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([
    import('zxing-wasm/reader'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  // Ohne diese Zeile holte das Paket seine Datei von einem fremden Server.
  prepareZXingModule({
    overrides: { locateFile: (pfad: string, vorsatz: string) => (pfad.endsWith('.wasm') ? wasm : vorsatz + pfad) },
  });
  return readBarcodes;
}

/** Warum die Kamera nicht aufgeht — in einem Satz, mit dem sich etwas anfangen lässt. */
function kamerafehler(fehler: unknown): string {
  const name = fehler instanceof DOMException ? fehler.name : '';
  if (name === 'NotAllowedError') {
    return (
      'Die Kamera ist für diese Seite nicht freigegeben. Bitte in den Einstellungen des ' +
      'Browsers erlauben — oder die ISBN eintippen.'
    );
  }
  if (name === 'NotFoundError') {
    return 'An diesem Gerät wurde keine Kamera gefunden. Bitte die ISBN eintippen.';
  }
  return 'Die Kamera ließ sich nicht starten. Bitte die ISBN eintippen.';
}

/**
 * Öffnet das Kamerafenster und gibt die erste gelesene ISBN zurück.
 *
 * `null`, wenn das Fenster geschlossen wurde. Die Kamera geht in jedem Fall wieder aus —
 * ein Licht, das weiterleuchtet, ist das Letzte, was Vertrauen schafft.
 */
export async function scanneIsbn(fenster: HTMLDialogElement): Promise<string | null> {
  const video = fenster.querySelector('video')!;
  const hinweis = fenster.querySelector<HTMLElement>('[data-rolle="hinweis"]')!;
  const leinwand = document.createElement('canvas');
  const stift = leinwand.getContext('2d', { willReadFrequently: true })!;

  hinweis.textContent = 'Kamera wird gestartet …';
  fenster.showModal();

  let strom: MediaStream | null = null;
  try {
    const leser = ladeLeser();
    // Wird unten abgewartet; bis dahin soll ein Fehler nicht als unbehandelt gelten.
    leser.catch(() => undefined);

    try {
      strom = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (fehler) {
      hinweis.textContent = kamerafehler(fehler);
      await new Promise((fertig) => fenster.addEventListener('close', fertig, { once: true }));
      return null;
    }

    video.srcObject = strom;
    await video.play();
    const lies = await leser;
    hinweis.textContent = 'Halten Sie den Strichcode auf der Buchrückseite in den Rahmen.';

    while (fenster.open) {
      if (video.videoWidth > 0) {
        leinwand.width = video.videoWidth;
        leinwand.height = video.videoHeight;
        stift.drawImage(video, 0, 0);
        const bild = stift.getImageData(0, 0, leinwand.width, leinwand.height);

        for (const { text } of await lies(bild, { formats: ['EAN13'], tryHarder: true })) {
          if (istBuchcode(text)) return text;
          hinweis.textContent =
            'Das ist kein Buch-Strichcode. Gesucht ist der, dessen Zahl mit 978 oder 979 beginnt.';
        }
      }
      await new Promise((weiter) => setTimeout(weiter, PAUSE_MS));
    }

    return null;
  } finally {
    for (const spur of strom?.getTracks() ?? []) spur.stop();
    video.srcObject = null;
    if (fenster.open) fenster.close();
  }
}
