import { useEffect, useState } from 'react';
import { ClientView } from '../components/ClientView';
import { isShareKey, readSnapshot } from '../services/share';

/** Vue locale en lecture seule ; les mises à jour viennent de l’autre onglet. */
export function ClientRoute({ shareId }: { shareId: string }) {
  const [snapshot, setSnapshot] = useState(() => readSnapshot(shareId));
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (isShareKey(event.key)) setSnapshot(readSnapshot(shareId)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [shareId]);
  return <ClientView snapshot={snapshot} />;
}
