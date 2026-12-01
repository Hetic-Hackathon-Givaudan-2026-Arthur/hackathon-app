import {
  CATEGORIES,
  detectCategories,
  normalize,
  type CategoryId,
} from './triggeredChoices.ts';

// Les termes de décision restent locaux, y compris les noms des options préparées.
// Ne pas utiliser tous les synonymes de recherche d'images : « mer », « pierre »,
// « eau » ou « gel douche » restent des informations utiles au brief IA.
const reserved = [
  ...new Set(
    [
      ...CATEGORIES.flatMap((category) => [
        ...category.triggerTerms,
        ...category.options.map((option) => option.label),
      ]),
      'citrons',
      'oranges',
      'mandarines',
      'clémentine',
      'clémentines',
      'pamplemousses',
      'kiwis',
      'calanque',
      'villages de pierre',
      'village perché',
      'villages perchés',
      'oliveraies',
      'olivier',
      'oliviers',
      'marché',
      'marchés provençaux',
      'port',
      'ports méditerranéens',
      'textures',
      'mousses',
      'mousses légères',
      'mousses crémeuses',
      'eaux fraîches',
      'gels fondants',
      'soyeux',
      'soie',
      'satin',
      'brumes',
      'duvets',
      'peaux',
    ].map(normalize),
  ),
]
  .map((term) => term.split(' '))
  .sort((a, b) => b.length - a.length);

const filler = new Set(
  (
    'a au aux avec c ca ce cela ces cet cette d dans de des du elle en est et eux il ils j je l la le les leur lui m ma me mes moi mon n ne ni nos notre nous on ou par pas pour qu que quel quelle quels quelles qui s sa se ses si son sur t ta te tes toi ton tu un une vos votre vous y à ça ' +
    'ai as avons avez ont suis es sommes sont etre etait sera serait veux veut voulons voudrais voudrait voudrions souhaitez souhaite souhaitons souhaiter aimerais aimerait aimerions aime aimez aimer choisir choisis choisit choisissez choisissons choisi prend prends prendre mettre mets mettons prefere preferer preferes preferons prefererais prefererait plutot aussi surtout bien tres vraiment simplement uniquement seulement quelque chose comme donc alors oui non merci faut faudrait peut peux pourrait pouvons pense penser pensons evoque evoquer rappelle rappeler rappelle'
  )
    .split(/\s+/)
    .map(normalize),
);

export interface RoutedSegment {
  categories: CategoryId[];
  backendText: string;
  filtered: boolean;
}

/** Détecte sur le texte original, puis retire les expressions réservées avant transport.
 * Les bornes de mots Unicode conservent les accents, la ponctuation et le texte non concerné.
 * Le filtrage est lexical, pas une analyse sémantique ou une détection de locuteur.
 */
export function routeSegment(text: string): RoutedSegment {
  const categories = detectCategories(text);
  const words = Array.from(text.matchAll(/[\p{L}\p{M}\p{N}]+/gu), (match) => ({
    value: normalize(match[0]),
    start: match.index!,
    end: match.index! + match[0].length,
  }));
  const cuts: { start: number; end: number }[] = [];
  for (let i = 0; i < words.length;) {
    const term = reserved.find((candidate) =>
      candidate.every((word, j) => words[i + j]?.value === word),
    );
    if (!term) {
      i++;
      continue;
    }
    cuts.push({ start: words[i].start, end: words[i + term.length - 1].end });
    i += term.length;
  }
  if (!cuts.length)
    return { categories, backendText: text.trim(), filtered: false };
  let result = '',
    end = 0;
  for (const cut of cuts) {
    result += text.slice(end, cut.start) + ' ';
    end = cut.end;
  }
  result += text.slice(end);
  // Nettoyage prudent des fins de groupes devenues orphelines. Les autres mots
  // restent présents, y compris les négations qui portent sur un contenu conservé.
  const orphan =
    /\b(?:de|du|des|un|une|le|la|les|au|aux|en|sur|pour|avec|à)\s+(?=$|[,.;!?]|\b(?:et|ou|mais)\b)/giu;
  result = result.replace(
    /\b(?:d|l)[’']\s*(?=$|[,.;!?]|\b(?:et|ou|mais)\b)/giu,
    ' ',
  );
  for (let i = 0; i < 3; i++) result = result.replace(orphan, ' ');
  result = result
    .replace(
      /\b(?:qui|que)\s+(?:évoque|évoquent|rappelle|rappellent|ressemble à|fait penser à)\s*(?=$|[,.;!?])/giu,
      ' ',
    )
    .replace(
      /^(\s*(?:je|nous|on)\s+(?:veux|voudrais|souhaite|souhaitons|veut|voulons|préfère|aimerais))\s+(?:et|ou)\b/iu,
      '$1 ',
    )
    .replace(
      /^\s*(?:je|nous|on)\s+(?:ne|n[’'])\s*(?:veux|voudrais|souhaite|veut|voulons|souhaitons|aime|aimons)\s+pas\s*[,;]?\s*mais\b/iu,
      ' ',
    )
    .replace(/^\s*pas\s*[,;]?\s*mais\b/iu, ' ')
    .replace(/\b(?:et|ou|ni)\s*(?=$|[,.;!?])/giu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/^[\s,.;:!?–-]+|[\s,;:–-]+$/g, '')
    .trim();
  const meaningful = normalize(result)
    .split(' ')
    .some((word) => word && !filler.has(word));
  return { categories, backendText: meaningful ? result : '', filtered: true };
}
