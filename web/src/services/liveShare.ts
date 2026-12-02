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

export type SpeechMessage =
  | { type: 'speech-final'; id: string; text: string }
  | {
      type: 'speech-state';
      listening: boolean;
      supported: boolean;
      interim: string;
      error: string;
    };

/** Validate ephemeral microphone messages before forwarding to the IA. */
export function resolveSpeechMessage(value: unknown): SpeechMessage | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (
    data.type === 'speech-final' &&
    typeof data.id === 'string' &&
    data.id.length > 0 &&
    data.id.length <= 100 &&
    typeof data.text === 'string' &&
    data.text.trim() &&
    data.text.length <= 20000
  )
    return { type: 'speech-final', id: data.id, text: data.text.trim() };
  if (
    data.type === 'speech-state' &&
    typeof data.listening === 'boolean' &&
    typeof data.supported === 'boolean' &&
    typeof data.interim === 'string' &&
    typeof data.error === 'string'
  )
    return {
      type: 'speech-state',
      listening: data.listening,
      supported: data.supported,
      interim: data.interim.slice(0, 20000),
      error: data.error.slice(0, 1000),
    };
  return null;
}

/** Seul un choix ouvert par l’atelier après détection d’un mot-clé peut être accepté.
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
