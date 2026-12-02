import type { ShareSnapshot } from '../types/moodboard.ts';
import {
  CATEGORIES,
  type CategoryId,
  type Choice,
} from '../data/triggeredChoices.ts';
import { imageBank } from '../data/imageBank.ts';

export type ChoiceAction =
  | {
      type: 'choice';
      categoryId: CategoryId;
      requestId: string;
      optionId: string | null;
      fallback?: boolean;
    }
  | {
      type: 'choice-dismiss';
      categoryId: CategoryId;
      requestId: string;
    };

export type ResolvedChoiceAction = {
  categoryId: CategoryId;
  requestId: string;
  choice: Choice | null;
  dismissed: boolean;
};

export type LiveShareMessage =
  | { type: 'request' }
  | { type: 'snapshot'; snapshot: ShareSnapshot }
  | { type: 'ping' }
  | { type: 'pong' }
  | ChoiceAction;

/** Seul un choix explicitement ouvert par le commercial peut être accepté.
 * Le nonce empêche une réponse ancienne de modifier une nouvelle scène.
 * Les URLs ne sont jamais acceptées depuis l'autre onglet.
 */
export function resolveChoiceAction(
  value: unknown,
  snapshot: ShareSnapshot | null,
): ResolvedChoiceAction | null {
  const interaction = snapshot?.interaction;
  const request = interaction?.request;

  if (
    !interaction ||
    !request ||
    !['running', 'paused'].includes(snapshot?.status ?? '')
  )
    return null;

  if (typeof value !== 'object' || value === null) return null;

  const action = value as Partial<ChoiceAction>;

  if (action.type !== 'choice' && action.type !== 'choice-dismiss') return null;

  const category = CATEGORIES.find((item) => item.id === action.categoryId);

  if (
    !category ||
    !interaction.ids.includes(category.id) ||
    request.categoryId !== category.id ||
    request.requestId !== action.requestId
  )
    return null;

  const base = {
    categoryId: category.id,
    requestId: request.requestId,
  };

  if (action.type === 'choice-dismiss')
    return { ...base, choice: null, dismissed: true };

  // Vérification explicite pour TypeScript.
  if (action.type !== 'choice') return null;

  if (action.optionId === null)
    return { ...base, choice: null, dismissed: false };

  const option = category.options.find((item) => item.id === action.optionId);

  if (!option || typeof action.fallback !== 'boolean') return null;

  const entry = imageBank[option.id];

  return {
    ...base,
    dismissed: false,
    choice: {
      option,
      fallback: action.fallback,
      src: action.fallback ? entry.fallback : entry.src,
    },
  };
}

/** Dedicated same-origin channel: large data URLs do not have to fit in localStorage. */
export function openLiveShare(shareId: string): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel(`accordel:experience:${shareId}`);
  } catch {
    return null;
  }
}
