import type { CategoryId } from './triggeredChoices.ts';
import type { ChoiceRequest } from '../types/moodboard.ts';

/** Detection only makes a category available to the operator. */
export function availableChoices(
  detected: CategoryId[],
  completed: CategoryId[],
  active?: ChoiceRequest,
): CategoryId[] {
  return [...new Set(detected)].filter(
    (id) => !completed.includes(id) && active?.categoryId !== id,
  );
}

/** Only an explicit operator action creates a client request. */
export function openChoiceRequest(
  categoryId: CategoryId,
  detected: CategoryId[],
  completed: CategoryId[],
  nonce: string,
  active?: ChoiceRequest,
): ChoiceRequest | undefined {
  if (active || !availableChoices(detected, completed).includes(categoryId))
    return undefined;
  return { categoryId, requestId: `${nonce}:${categoryId}` };
}
