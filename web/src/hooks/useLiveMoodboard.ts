import { useCallback, useEffect, useRef, useState } from 'react';
import type { CategoryId } from '../data/triggeredChoices';
import { routeSegment } from '../data/choiceRouting';
import { useSpeechRecognition } from './useSpeechRecognition';
import type { SpeechMessage } from '../services/liveShare';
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
  const [transcript, setTranscript] = useState('');
  const [mic, setMic] = useState({
    listening: false,
    supported: true,
    interim: '',
    error: '',
  });
  const seenSpeech = useRef(new Set<string>());
  const lastMicState = useRef(0);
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

  const onFinal = useCallback(
    (text: string, source: 'client' | 'commercial') => {
      if (statusRef.current !== 'running' || !text.trim()) return;
      setTranscript((previous) =>
        [
          previous,
          `${source === 'client' ? 'Micro client' : 'Micro commercial'} : ${text.trim()}`,
        ]
          .filter(Boolean)
          .join('\n'),
      );
      const { categories, backendText } = routeSegment(text);
      if (categories.length)
        setTriggeredCategories((previous) => {
          const next = [...new Set([...previous, ...categories])];
          return next.length === previous.length ? previous : next;
        });
      if (socketRef.current?.sendTranscript(backendText))
        setSegmentCount((count) => count + 1);
    },
    [],
  );

  const commercialFinal = useCallback(
    (text: string) => onFinal(text, 'commercial'),
    [onFinal],
  );
  const commercialMic = useSpeechRecognition(commercialFinal);
  const { stop: stopCommercial } = commercialMic;
  useEffect(() => {
    if (status !== 'running') stopCommercial();
  }, [status, stopCommercial]);

  const receiveSpeech = useCallback(
    (message: SpeechMessage) => {
      if (statusRef.current !== 'running') return;
      if (message.type === 'speech-state') {
        lastMicState.current = Date.now();
        setMic({
          listening: message.listening,
          supported: message.supported,
          interim: message.interim,
          error: message.error,
        });
      } else if (!seenSpeech.current.has(message.id)) {
        seenSpeech.current.add(message.id);
        onFinal(message.text, 'client');
      }
    },
    [onFinal],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (Date.now() - lastMicState.current > 10000)
        setMic((previous) =>
          previous.listening || previous.interim
            ? { ...previous, listening: false, interim: '' }
            : previous,
        );
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const start = useCallback(() => {
    if (statusRef.current !== 'idle') return;
    setTranscript('');
    setMic({ listening: false, supported: true, interim: '', error: '' });
    seenSpeech.current.clear();
    setError('');
    setTriggeredCategories([]);
    setImages([]);
    setKeywords([]);
    setInsight(WAITING);
    setInsights([]);
    setSegmentCount(0);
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
      setStatus('running');
      socket.connect();
    } catch (reason) {
      statusRef.current = 'idle';
      setError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de créer la session.',
      );
    }
  }, []);

  const togglePause = useCallback(() => {
    if (statusRef.current === 'running') {
      statusRef.current = 'paused';
      setStatus('paused');
      setMic((previous) => ({ ...previous, listening: false, interim: '' }));
    } else if (statusRef.current === 'paused') {
      statusRef.current = 'running';
      setStatus('running');
    }
  }, []);

  const finish = useCallback(() => {
    statusRef.current = 'finished';
    setStatus('finished');
    setMic((previous) => ({ ...previous, listening: false, interim: '' }));
    // Garder le socket ouvert : le serveur peut encore livrer les analyses/images.
    // Aucun message de fin/flush n'est prévu par le backend fourni.
  }, []);

  const reopen = useCallback(() => {
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);
  const removeImage = useCallback((id: string) => {
    removedRef.current.add(id);
    setImages((previous) => previous.filter((image) => image.id !== id));
  }, []);

  // Les choix locaux rejoignent la composition et sa palette globale.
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
    receiveSpeech,
    transcript,
    interim: mic.interim,
    listening: mic.listening,
    supported: mic.supported,
    error: error || mic.error,
    socketState,
    segmentCount,
    commercialMic,
  };
}
