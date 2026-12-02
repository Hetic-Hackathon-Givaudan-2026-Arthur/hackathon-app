import { detectCategories, type CategoryId } from './triggeredChoices.ts';

/** Both microphones use this path: detect locally, send the whole final text. */
export function routeSegment(text: string): {
  categories: CategoryId[];
  backendText: string;
} {
  const backendText = text.trim();
  return { categories: detectCategories(backendText), backendText };
}
