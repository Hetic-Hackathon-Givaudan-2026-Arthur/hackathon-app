import { renderToStaticMarkup } from 'react-dom/server';
import widgetCss from '../styles/widget.css?inline';
import appointmentsCss from '../styles/appointments.css?inline';
import provenanceCss from '../styles/provenance.css?inline';
import clientCss from '../styles/client.css?inline';
import refinementsCss from '../styles/refinements.css?inline';
import baseCss from '../index.css?inline';
import logoSrc from '../assets/logo-accordel.png?inline';
import studioCss from '../styles/studio.css?inline';
import { paletteFromImage } from '../features/experience/palette';
import type { Palette } from '../features/experience/palette';
import { ClientComposition } from '../components/ClientView';
import type { ShareSnapshot } from '../types/moodboard';
import { saveTextFile } from './download';
import type { SaveOutcome } from './download';

/** La page envoyée au client, figée telle qu'elle s'affiche dans l'onglet de partage (après les retraits d'images du commercial). */
export function buildClientPageHtml(
  snapshot: ShareSnapshot,
  palette?: Palette,
): string {
  const body = renderToStaticMarkup(
    ClientComposition({
      snapshot: { ...snapshot, status: 'finished' },
      logoSrc,
      palette,
    }),
  );
  const title = `Brief${snapshot.company ? ` · ${snapshot.company}` : ''}`;
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
<style>${baseCss}\n${[widgetCss, appointmentsCss, provenanceCss, clientCss, refinementsCss, studioCss].join('\n')}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

export function clientPageFileName(company: string): string {
  const slug = company
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `brief-${slug || 'client'}.html`;
}

export async function exportClientPage(
  snapshot: ShareSnapshot,
): Promise<{ fileName: string; outcome: SaveOutcome }> {
  const fileName = clientPageFileName(snapshot.company);
  const latest = snapshot.images.at(-1);
  const palette = latest ? await paletteFromImage(latest.src) : undefined;
  const images = await Promise.all(
    snapshot.images.map(async (image) => {
      if (!image.src.startsWith('/images/')) return image;
      const response = await fetch(image.src);
      if (!response.ok) throw new Error('Image locale indisponible');
      const blob = await response.blob();
      if (!blob.type.startsWith('image/'))
        throw new Error('Image locale invalide');
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      return { ...image, src };
    }),
  );
  return saveTextFile(
    fileName,
    buildClientPageHtml({ ...snapshot, images }, palette),
    'text/html;charset=utf-8',
  ).then((outcome) => ({ fileName, outcome }));
}
