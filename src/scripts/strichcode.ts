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
 * Full HD statt der üblichen kleinen Vorschau: Bei 720 Zeilen sind die feinen Striche
 * nur wenige Bildpunkte breit und verschwimmen, auch wenn die Linse scharf stellt.
 */
const BILDGROESSE = { width: { ideal: 1920 }, height: { ideal: 1080 } };

/** Hier steht die Kamera, die jemand mit „Andere Kamera“ gewählt hat. */
const MERKER = 'scankamera';

/** Nach dieser Zeit ohne Treffer kommt der Rat mit Abstand und Foto. */
const GEDULD_MS = 7000;

const HINWEIS_HALTEN =
  'Halten Sie den Strichcode in den Rahmen, etwa 20 bis 30 cm von der Kamera entfernt.';

/** Was TypeScript von den Fähigkeiten einer Kamera noch nicht kennt. */
interface Kameraumfang extends MediaTrackCapabilities {
  focusMode?: string[];
  zoom?: { min: number; max: number };
}

/** Der Speicher kann gesperrt sein (privates Fenster). Dann wird eben nichts gemerkt. */
function gemerkteKamera(): string | null {
  try {
    return localStorage.getItem(MERKER);
  } catch {
    return null;
  }
}

function merkeKamera(id: string): void {
  try {
    localStorage.setItem(MERKER, id);
  } catch {
    /* siehe oben */
  }
}

/** Die Kameras auf der Rückseite; an einem Rechner ohne solche einfach alle. */
async function rueckkameras(): Promise<MediaDeviceInfo[]> {
  const alle = (await navigator.mediaDevices.enumerateDevices()).filter((g) => g.kind === 'videoinput');
  const hinten = alle.filter((g) => !/front|vorder/i.test(g.label));
  return hinten.length > 0 ? hinten : alle;
}

/** Öffnet eine bestimmte Kamera, oder die auf der Rückseite, wenn es sie nicht (mehr) gibt. */
async function oeffneKamera(id: string | null): Promise<MediaStream> {
  if (id) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { deviceId: { exact: id }, ...BILDGROESSE },
      });
    } catch (fehler) {
      if (fehler instanceof DOMException && fehler.name === 'NotAllowedError') throw fehler;
    }
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, ...BILDGROESSE },
  });
}

/**
 * Lässt die Kamera laufend nachstellen und holt das Bild doppelt so nah heran.
 *
 * Der Zoom ist der eigentliche Kniff: Handylinsen stellen unter etwa 20 cm oft nicht mehr
 * scharf. Mit doppelter Vergrößerung füllt der Strichcode den Rahmen schon aus einem
 * Abstand, in dem sie es können. Was die Kamera nicht anbietet, wird nicht verlangt.
 */
async function stelleScharf(spur: MediaStreamTrack): Promise<void> {
  const kann = (spur.getCapabilities?.() ?? {}) as Kameraumfang;
  const wunsch: { focusMode?: string; zoom?: number } = {};
  if (kann.focusMode?.includes('continuous')) wunsch.focusMode = 'continuous';
  if (kann.zoom && kann.zoom.min <= 2 && kann.zoom.max >= 2) wunsch.zoom = 2;
  if (Object.keys(wunsch).length === 0) return;
  try {
    await spur.applyConstraints({ ...BILDGROESSE, advanced: [wunsch as MediaTrackConstraintSet] });
  } catch {
    // Dann bleibt das Bild, wie es ist — immer noch besser als gar keines.
  }
}

/**
 * Öffnet das Kamerafenster und gibt die erste gelesene ISBN zurück.
 *
 * Zwei Wege führen hin: das laufende Bild und ein Foto mit der Kamera-App des Handys. Die
 * App stellt auch dort scharf, wo der Browser keinen Zugriff auf die Schärfe bekommt.
 *
 * `null`, wenn das Fenster geschlossen wurde. Die Kamera geht in jedem Fall wieder aus —
 * ein Licht, das weiterleuchtet, ist das Letzte, was Vertrauen schafft.
 */
export async function scanneIsbn(fenster: HTMLDialogElement): Promise<string | null> {
  const video = fenster.querySelector('video')!;
  const hinweis = fenster.querySelector<HTMLElement>('[data-rolle="hinweis"]')!;
  const wechsler = fenster.querySelector<HTMLButtonElement>('[data-rolle="wechseln"]')!;
  const foto = fenster.querySelector<HTMLInputElement>('[data-rolle="foto"]')!;
  const leinwand = document.createElement('canvas');
  const stift = leinwand.getContext('2d', { willReadFrequently: true })!;

  const ende = new AbortController();
  const { signal } = ende;
  const leser = ladeLeser();

  let strom: MediaStream | null = null;
  /** Zählt mit jedem Start und Stopp hoch: So merkt eine alte Schleife, dass sie überholt ist. */
  let lauf = 0;

  /** Liest, was gerade auf der Leinwand steht. */
  async function lies(): Promise<{ isbn: string | null; fremd: boolean }> {
    const bild = stift.getImageData(0, 0, leinwand.width, leinwand.height);
    const gelesen = await (await leser)(bild, { formats: ['EAN13'], tryHarder: true });
    const isbn = gelesen.map((g) => g.text).find(istBuchcode) ?? null;
    return { isbn, fremd: !isbn && gelesen.length > 0 };
  }

  function stoppe(): void {
    lauf++;
    for (const spur of strom?.getTracks() ?? []) spur.stop();
    strom = null;
    video.srcObject = null;
  }

  /** Startet die Kamera und liest, bis etwas gefunden oder die Kamera angehalten wird. */
  async function filme(wunsch: string | null, melde: (isbn: string) => void): Promise<void> {
    stoppe();
    const meiner = lauf;
    const ueberholt = (): boolean => meiner !== lauf || signal.aborted;

    let neu: MediaStream;
    try {
      neu = await oeffneKamera(wunsch);
      // Android nennt die Hauptkamera „camera 0“ (früher „camera2 0“), gibt aber manchmal
      // eine Weitwinkellinse her, die in der Nähe nie scharf wird.
      const haupt = (await rueckkameras()).find((k) => /^camera2? 0\b/i.test(k.label));
      if (!wunsch && haupt && neu.getVideoTracks()[0]?.getSettings().deviceId !== haupt.deviceId) {
        for (const spur of neu.getTracks()) spur.stop();
        neu = await oeffneKamera(haupt.deviceId);
      }
    } catch (fehler) {
      if (!ueberholt()) hinweis.textContent = kamerafehler(fehler);
      return;
    }
    if (ueberholt()) {
      for (const spur of neu.getTracks()) spur.stop();
      return;
    }

    strom = neu;
    video.srcObject = neu;
    await stelleScharf(neu.getVideoTracks()[0]!);
    if (ueberholt()) return;
    await video.play();
    wechsler.hidden = (await rueckkameras()).length < 2;
    await leser;
    if (ueberholt()) return;
    hinweis.textContent = HINWEIS_HALTEN;

    const beginn = Date.now();
    let geraten = false;
    while (!ueberholt()) {
      if (video.videoWidth > 0) {
        leinwand.width = video.videoWidth;
        leinwand.height = video.videoHeight;
        stift.drawImage(video, 0, 0);
        const { isbn, fremd } = await lies();
        if (ueberholt()) return;
        if (isbn) return melde(isbn);
        if (fremd) {
          hinweis.textContent =
            'Das ist kein Buch-Strichcode. Gesucht ist der, dessen Zahl mit 978 oder 979 beginnt.';
        } else if (!geraten && Date.now() - beginn > GEDULD_MS) {
          geraten = true;
          hinweis.textContent =
            'Ist das Bild unscharf? Gehen Sie etwas weiter weg oder drücken Sie „Foto machen“.';
        }
      }
      await new Promise((weiter) => setTimeout(weiter, PAUSE_MS));
    }
  }

  /** Liest ein Foto. Erst klein, dann größer: Ein ferner Strichcode braucht mehr Bildpunkte. */
  async function liesFoto(datei: File): Promise<string | null> {
    const bild = await createImageBitmap(datei);
    try {
      for (const kante of [1600, 3200]) {
        const mass = Math.min(1, kante / Math.max(bild.width, bild.height));
        leinwand.width = Math.round(bild.width * mass);
        leinwand.height = Math.round(bild.height * mass);
        stift.drawImage(bild, 0, 0, leinwand.width, leinwand.height);
        const { isbn } = await lies();
        if (isbn || mass === 1) return isbn;
      }
      return null;
    } finally {
      bild.close();
    }
  }

  hinweis.textContent = 'Kamera wird gestartet …';
  wechsler.hidden = true;
  foto.value = '';
  fenster.showModal();

  try {
    return await new Promise<string | null>((fertig, gescheitert) => {
      const starte = (id: string | null): void => {
        filme(id, fertig).catch(gescheitert);
      };

      fenster.addEventListener('close', () => fertig(null), { signal });

      wechsler.addEventListener(
        'click',
        async () => {
          const jetzige = strom?.getVideoTracks()[0]?.getSettings().deviceId;
          const kameras = await rueckkameras();
          const naechste = kameras[(kameras.findIndex((k) => k.deviceId === jetzige) + 1) % kameras.length];
          if (!naechste) return;
          merkeKamera(naechste.deviceId);
          hinweis.textContent = 'Kamera wird gewechselt …';
          starte(naechste.deviceId);
        },
        { signal },
      );

      // Zwei Programme können die Kamera nicht zugleich haben: Für das Foto geht sie hier aus.
      foto.addEventListener('click', stoppe, { signal });
      foto.addEventListener('cancel', () => starte(gemerkteKamera()), { signal });
      foto.addEventListener(
        'change',
        async () => {
          const datei = foto.files?.[0];
          if (!datei) return;
          hinweis.textContent = 'Foto wird gelesen …';
          let isbn: string | null = null;
          try {
            isbn = await liesFoto(datei);
          } catch (fehler) {
            console.error(fehler);
          }
          // Sonst löste dasselbe Foto kein zweites Mal ein `change` aus.
          foto.value = '';
          if (isbn) return fertig(isbn);
          hinweis.textContent =
            'Auf dem Foto war kein Buch-Strichcode zu lesen. Bitte noch einmal, mit dem ganzen ' +
            'Strichcode im Bild, oder die ISBN eintippen.';
        },
        { signal },
      );

      starte(gemerkteKamera());
    });
  } finally {
    ende.abort();
    stoppe();
    if (fenster.open) fenster.close();
  }
}
