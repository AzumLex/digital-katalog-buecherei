/** Der kleine Umschlag als Element — für Zeilen, die erst im Browser entstehen. */
import type { Umschlag } from '../lib/umschlag.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Dasselbe Markup wie `Umschlag.astro`. */
export function baueUmschlag({ farbe, motiv }: Umschlag): HTMLElement {
  const huelle = document.createElement('span');
  huelle.className = `umschlag farbe-${farbe}`;
  huelle.setAttribute('aria-hidden', 'true');

  const bild = document.createElementNS(SVG, 'svg');
  bild.setAttribute('class', 'motiv');
  const verweis = document.createElementNS(SVG, 'use');
  verweis.setAttribute('href', `/motive.svg#${motiv}`);
  bild.append(verweis);
  huelle.append(bild);
  return huelle;
}
