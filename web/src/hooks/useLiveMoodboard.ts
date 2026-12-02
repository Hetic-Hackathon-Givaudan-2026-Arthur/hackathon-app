import { useCallback, useEffect, useRef, useState } from 'react';
import {
  keywordKey,
  matchesKeywordConcept,
  type CategoryId,
} from '../data/triggeredChoices';
import { routeSegment } from '../data/choiceRouting';
import { useSpeechRecognition } from './useSpeechRecognition';
import { DATA_AI_WS_URL, DataAiSocket } from '../services/dataAiSocket';
import type { SocketState } from '../services/dataAiSocket';
import type {
  MeetingStatus,
  Insight,
  InsightState,
  Keyword,
  MoodboardImage,
} from '../types/moodboard';

const WAITING: InsightState = {
  text: 'Les intentions apparaîtront après réception d’une analyse du serveur.',
  origin: null,
  sources: [],
};

/** Coordinate speech input, live analysis updates, and moodboard state. */
export function useLiveMoodboard() {
  const [triggeredCategories, setTriggeredCategories] = useState<CategoryId[]>(
    [],
  );
  const [status, setStatus] = useState<MeetingStatus>('idle');
  const [images, setImages] = useState<MoodboardImage[]>([]);
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [insight, setInsight] = useState<InsightState>(WAITING);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [error, setError] = useState('');
  const [socketState, setSocketState] = useState<SocketState>('disconnected');
  const [segmentCount, setSegmentCount] = useState(0);
  const [filteredCount, setFilteredCount] = useState(0);
  const statusRef = useRef<MeetingStatus>('idle');
  const socketRef = useRef<DataAiSocket | null>(null);
  const seenAnalyses = useRef(new Set<string>());
  const invalidatedAnalyses = useRef(new Set<string>());
  const analysisContent = useRef(
    new Map<
      string,
      { insight: Insight | null; keywords: Keyword[]; visualKeywords: string[] }
    >(),
  );
  const removedRef = useRef(new Set<string>());

  useEffect(
    () => () => {
      socketRef.current?.close();
      socketRef.current = null;
    },
    [],
  );

  const onFinal = useCallback((text: string) => {
    if (statusRef.current !== 'running' || !text.trim()) return;
    const { categories, backendText, filtered } = routeSegment(text);
    if (filtered) setFilteredCount((count) => count + 1);
    if (categories.length)
      setTriggeredCategories((previous) => {
        const next = [...new Set([...previous, ...categories])];
        return next.length === previous.length ? previous : next;
      });
    if (backendText && socketRef.current?.sendTranscript(backendText))
      setSegmentCount((count) => count + 1);
  }, []);

  const onFatal = useCallback(() => {
    if (statusRef.current === 'finished') return;
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);
  const speech = useSpeechRecognition(onFinal, onFatal);

  const start = useCallback(() => {
    if (!speech.supported) {
      setError(
        'Reconnaissance vocale indisponible. Utilise Chrome sur localhost ou HTTPS.',
      );
      return;
    }
    if (statusRef.current !== 'idle') return;
    speech.clear();
    setError('');
    setTriggeredCategories([]);
    setImages([]);
    setKeywords([]);
    setInsight(WAITING);
    setInsights([]);
    setSegmentCount(0);
    setFilteredCount(0);
    seenAnalyses.current.clear();
    invalidatedAnalyses.current.clear();
    analysisContent.current.clear();
    removedRef.current.clear();
    socketRef.current?.close();
    try {
      const sessionId = Array.from(
        crypto.getRandomValues(new Uint8Array(16)),
        (byte) => byte.toString(16).padStart(2, '0'),
      ).join('');
      const socket = new DataAiSocket(DATA_AI_WS_URL, sessionId, {
        onState: (state) => {
          setSocketState(state);
          if (state === 'connected') setError('');
        },
        onError: setError,
        onEvent: (event) => {
          if (event.type === 'error') {
            setError(`${event.code} : ${event.message}`);
            return;
          }
          if (
            event.type !== 'analysis' ||
            seenAnalyses.current.has(event.analysisId) ||
            invalidatedAnalyses.current.has(event.analysisId)
          )
            return;
          const invalidatedAnalysisIds = new Set<string>();
          if (event.supersedesAnalysisId) {
            const supersededId = event.supersedesAnalysisId;
            invalidatedAnalyses.current.add(supersededId);
            invalidatedAnalysisIds.add(supersededId);
            analysisContent.current.delete(supersededId);
          }
          const announcedRemovals = event.removedConcepts ?? [];
          const visibleTerms = Array.from(
            analysisContent.current.values(),
          ).flatMap((content) => [
            ...content.keywords.map((keyword) => keyword.text),
            ...content.visualKeywords,
            ...(content.insight ? [content.insight.text] : []),
          ]);
          const removedConcepts = announcedRemovals.filter((concept) =>
            visibleTerms.some((term) => matchesKeywordConcept(term, concept)),
          );
          const isRemoved = (text: string) =>
            removedConcepts.some((concept) =>
              matchesKeywordConcept(text, concept),
            );
          if (removedConcepts.length) {
            for (const [analysisId, content] of analysisContent.current) {
              const keywords = content.keywords.filter(
                (keyword) => !isRemoved(keyword.text),
              );
              const visualKeywords = content.visualKeywords.filter(
                (keyword) => !isRemoved(keyword),
              );
              const insight =
                content.insight && !isRemoved(content.insight.text)
                  ? content.insight
                  : null;
              if (
                keywords.length !== content.keywords.length ||
                visualKeywords.length !== content.visualKeywords.length ||
                insight !== content.insight
              ) {
                invalidatedAnalysisIds.add(analysisId);
                invalidatedAnalyses.current.add(analysisId);
                analysisContent.current.set(analysisId, {
                  insight,
                  keywords,
                  visualKeywords,
                });
              }
            }
          }
          const keywords = event.keywords.filter(
            (keyword) => !isRemoved(keyword.text),
          );
          const visualKeywords = (event.visualKeywords ?? []).filter(
            (keyword) => !isRemoved(keyword),
          );
          const insight =
            event.insight && !isRemoved(event.insight.text)
              ? event.insight
              : null;
          if (
            keywords.length !== event.keywords.length ||
            visualKeywords.length !== (event.visualKeywords ?? []).length ||
            insight !== event.insight
          ) {
            invalidatedAnalysisIds.add(event.analysisId);
            invalidatedAnalyses.current.add(event.analysisId);
          }
          if (invalidatedAnalysisIds.size) {
            setImages((previous) =>
              previous.filter(
                (image) =>
                  !Array.from(invalidatedAnalysisIds).some((analysisId) =>
                    image.id.startsWith(`${analysisId}:`),
                  ),
              ),
            );
          }
          seenAnalyses.current.add(event.analysisId);
          analysisContent.current.set(event.analysisId, {
            insight,
            keywords,
            visualKeywords,
          });
          const keywordsByText = new Map<string, Keyword>();
          const insightsByText = new Map<string, Insight>();
          const nextInsights: Insight[] = [];
          for (const content of analysisContent.current.values()) {
            for (const keyword of content.keywords) {
              const key = keywordKey(keyword.text);
              if (!key) continue;
              const existing = keywordsByText.get(key);
              if (
                !existing ||
                keyword.text.trim().length < existing.text.trim().length
              )
                keywordsByText.set(key, keyword);
            }
            if (content.insight) {
              const key = keywordKey(content.insight.text);
              if (key) {
                const existing = insightsByText.get(key);
                if (
                  !existing ||
                  content.insight.text.trim().length <
                    existing.text.trim().length
                )
                  insightsByText.set(key, content.insight);
              }
            }
          }
          nextInsights.push(...insightsByText.values());
          setKeywords([...keywordsByText.values()]);
          setInsights(nextInsights);
          setInsight(
            event.insight ?? nextInsights[nextInsights.length - 1] ?? WAITING,
          );
        },
        onImage: (image) => {
          if (removedRef.current.has(image.id)) return;
          const separator = image.id.indexOf(':');
          if (
            separator > 0 &&
            invalidatedAnalyses.current.has(image.id.slice(0, separator))
          )
            return;
          setImages((previous) =>
            previous.some((item) => item.id === image.id)
              ? previous
              : [...previous, image],
          );
        },
      });
      socketRef.current = socket;
      statusRef.current = 'running';
      if (speech.start()) {
        setStatus('running');
        socket.connect();
      } else {
        statusRef.current = 'idle';
        socket.close();
        socketRef.current = null;
        setSocketState('disconnected');
      }
    } catch (reason) {
      statusRef.current = 'idle';
      setError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de créer la session.',
      );
    }
  }, [speech]);

  const togglePause = useCallback(() => {
    if (statusRef.current === 'running') {
      statusRef.current = 'paused';
      setStatus('paused');
      speech.stop();
    } else if (statusRef.current === 'paused' && speech.start()) {
      statusRef.current = 'running';
      setStatus('running');
    }
  }, [speech]);

  const finish = useCallback(() => {
    statusRef.current = 'finished';
    setStatus('finished');
    speech.stop();
    // Garder le socket ouvert : le serveur peut encore livrer les analyses/images.
    // Aucun message de fin/flush n'est prévu par le backend fourni.
  }, [speech]);

  const reopen = useCallback(() => {
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);
  const removeImage = useCallback((id: string) => {
    removedRef.current.add(id);
    setImages((previous) => previous.filter((image) => image.id !== id));
  }, []);

  // Les choix locaux partagent la chronologie des images du serveur : la palette
  // suit toujours le dernier visuel ajouté, quelle que soit sa source.
  const insertChoiceImage = useCallback(
    (category: CategoryId, image: MoodboardImage) => {
      setImages((previous) => [
        ...previous.filter(
          (item) => !item.id.startsWith(`choice:${category}:`),
        ),
        image,
      ]);
    },
    [],
  );
  const clearChoiceImage = useCallback((category: CategoryId) => {
    setImages((previous) =>
      previous.filter((item) => !item.id.startsWith(`choice:${category}:`)),
    );
  }, []);

  return {
    triggeredCategories,
    insertChoiceImage,
    clearChoiceImage,
    status,
    images,
    keywords,
    insight,
    insights,
    start,
    togglePause,
    finish,
    reopen,
    removeImage,
    transcript: speech.transcript,
    interim: speech.interim,
    listening: speech.listening,
    supported: speech.supported,
    error: error || speech.error,
    socketState,
    segmentCount,
    filteredCount,
  };
}
