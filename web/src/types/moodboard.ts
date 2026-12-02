import type { CategoryId, Choices } from '../data/triggeredChoices.ts';

/** Contrat utilisé par l'interface, indépendant du fournisseur Data/IA. */

/** Origine visible d'un élément : propos du client, interprétation ou choix validé. */
export type Origin = 'client' | 'interpretation' | 'selection';
export type Confidence = 'high' | 'medium' | 'low';

/** Provenance d'un élément. `sources` = phrases du client, mot pour mot. */
export interface Provenance {
  origin: Origin;
  sources: string[];
  confidence?: Confidence;
}

export interface MoodboardImage extends Provenance {
  id: string;
  src: string;
  alt: string;
  title: string;
  category: string;
}

export interface Keyword extends Provenance {
  text: string;
}

/** Intention détectée, affichée dans le panneau d'écoute. */
export interface Insight extends Provenance {
  text: string;
}

/** État affiché de l'intention : sans origine tant qu'il s'agit d'un texte d'attente. */
export interface InsightState {
  text: string;
  origin: Origin | null;
  sources: string[];
  confidence?: Confidence;
}

/** Ce que le client voit dans l'onglet partagé : valeurs, idées et moodboard, rien d'autre. */
export interface ChoiceRequest {
  categoryId: CategoryId;
  requestId: string;
}
export interface ChoiceInteraction {
  ids: CategoryId[];
  choices: Choices;
  request?: ChoiceRequest;
}

export interface ShareSnapshot {
  company: string;
  keywords: Keyword[];
  insights: Insight[];
  images: MoodboardImage[];
  updatedAt: number;
  status?: MeetingStatus;
  interaction?: ChoiceInteraction;
}

export type MeetingStatus = 'idle' | 'running' | 'paused' | 'finished';
