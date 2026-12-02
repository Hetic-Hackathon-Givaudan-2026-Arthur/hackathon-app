import { useCallback, useState } from 'react';
import type { SourceTarget } from '../../components/SourceBubble';

export function useSourceBubble() {
  const [bubble, setBubble] = useState<{
    target: SourceTarget;
    anchor: DOMRect;
  } | null>(null);
  const openSource = useCallback(
    (target: SourceTarget, element: HTMLElement) => {
      const anchor = element.getBoundingClientRect();
      setBubble((current) =>
        current?.target.id === target.id ? null : { target, anchor },
      );
    },
    [],
  );
  const closeBubble = useCallback(() => setBubble(null), []);
  return { bubble, openSource, closeBubble };
}
