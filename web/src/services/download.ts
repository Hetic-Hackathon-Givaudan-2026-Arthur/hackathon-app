export type SaveOutcome = 'requested' | 'failed';

/** Téléchargement standard du navigateur, sans dépendance à un hébergeur. */
export async function saveTextFile(
  filename: string,
  data: string,
  mime: string,
): Promise<SaveOutcome> {
  try {
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'requested';
  } catch {
    return 'failed';
  }
}
