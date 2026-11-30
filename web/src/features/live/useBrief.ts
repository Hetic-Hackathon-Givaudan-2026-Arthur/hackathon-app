import { useEffect, useState } from 'react';
import {
  buildSnapshot,
  createShareId,
  shareUrl,
  writeSnapshot,
} from '../../services/share';
import { exportClientPage } from '../../services/exportClientPage';
import type { Insight, Keyword, MoodboardImage } from '../../types/moodboard';

export function useBrief(
  company: string,
  keywords: Keyword[],
  insights: Insight[],
  images: MoodboardImage[],
) {
  const [shareId] = useState(createShareId);
  const [shared, setShared] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!shared) return;
    if (
      !writeSnapshot(
        shareId,
        buildSnapshot(company, keywords, insights, images),
      )
    ) {
      setShared(false);
      setMessage(
        'Le stockage local est plein ou indisponible. Exportez le brief en HTML.',
      );
    }
  }, [shareId, shared, company, keywords, insights, images]);
  function share() {
    if (
      !writeSnapshot(
        shareId,
        buildSnapshot(company, keywords, insights, images),
      )
    ) {
      setMessage('Partage local impossible. Exportez le brief en HTML.');
      return;
    }
    setShared(true);
    window.open(shareUrl(shareId), '_blank', 'noopener,noreferrer');
    setMessage(
      'Vue client ouverte dans un onglet : partagez-la pendant votre visio.',
    );
  }
  async function exportBrief() {
    try {
      const { fileName, outcome } = await exportClientPage(
        buildSnapshot(company, keywords, insights, images),
      );
      setMessage(
        outcome === 'requested'
          ? `Téléchargement demandé : ${fileName}.`
          : 'Export impossible.',
      );
    } catch {
      setMessage('Export impossible.');
    }
  }
  return { shared, message, share, exportBrief };
}
