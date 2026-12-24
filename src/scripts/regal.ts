/** Räumt das Bücherregal der Startseite auf Knopfdruck neu ein. */
import { titelPfad } from '../lib/pfade.ts';
import { ruecken, type Regalbuch } from '../lib/regal.ts';

export function starteRegal(): void {
  const knopf = document.querySelector<HTMLButtonElement>('#regal-neu');
  const liste = document.querySelector<HTMLUListElement>('#regal-buecher');
  const vorrat = document.querySelector('#regal-vorrat')?.textContent;
  if (!knopf || !liste || !vorrat) return;

  const buecher = JSON.parse(vorrat) as Regalbuch[];
  const imRegal = liste.children.length;
  /** Ab hier geht es beim nächsten Druck weiter — so kommt jedes Buch einmal dran. */
  let stelle = imRegal;

  knopf.hidden = false;
  knopf.addEventListener('click', () => {
    const naechste = Array.from({ length: imRegal }, (_, i) => buecher[(stelle + i) % buecher.length]!);
    stelle = (stelle + imRegal) % buecher.length;

    liste.replaceChildren(
      ...naechste.map((buch, i) => {
        const { klasse, stil, hinweis } = ruecken(buch, i);
        const link = document.createElement('a');
        link.className = klasse;
        link.style.cssText = stil;
        link.href = titelPfad(buch.id);
        link.title = hinweis;
        const titel = document.createElement('span');
        titel.textContent = buch.titel;
        link.append(titel);
        const platz = document.createElement('li');
        platz.append(link);
        return platz;
      }),
    );
  });
}
