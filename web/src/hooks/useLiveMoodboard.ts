import { useCallback, useEffect, useRef, useState } from 'react';
import type { CategoryId } from '../data/triggeredChoices';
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
            seenAnalyses.current.has(event.analysisId)
          )
            return;
          seenAnalyses.current.add(event.analysisId);
          setKeywords((previous) => {
            const seen = new Set(
              previous.map((item) => item.text.toLowerCase()),
            );
            return [
              ...previous,
              ...event.keywords.filter((item) => {
                const key = item.text.toLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              }),
            ];
          });
          if (event.insight) {
            const next = event.insight;
            setInsight(next);
            setInsights((previous) => [...previous, next]);
          }
        },
        onImage: (image) => {
          if (removedRef.current.has(image.id)) return;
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
