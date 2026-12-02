import {
  decodeDataAiMessage,
  encodeSegment,
  analysisSocketUrl,
  VisualFrames,
  makeLinkedMoodboardImage,
} from './liveProtocol.ts';
import type { DataAiEvent } from './liveProtocol.ts';
import type { MoodboardImage } from '../types/moodboard.ts';

export type SocketState =
  | 'not-configured'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';
export const DATA_AI_WS_URL =
  (import.meta.env?.VITE_DATA_AI_WS_URL ?? '').trim() || '/ws/analyse';

interface SocketOptions {
  onEvent: (event: DataAiEvent) => void;
  onImage: (image: MoodboardImage) => void;
  onState: (state: SocketState) => void;
  onError: (message: string) => void;
}

export class DataAiSocket {
  private socket: WebSocket | null = null;
  private closed = false;
  private retries = 0;
  private retryTimer: number | undefined;
  private connectionTimer: number | undefined;
  private pending: string[] = [];
  private frames = new VisualFrames();
  private sequence = 0;
  private readonly url: string;
  private readonly sessionId: string;
  private readonly options: SocketOptions;

  constructor(base: string, sessionId: string, options: SocketOptions) {
    this.url = analysisSocketUrl(base, window.location.href);
    this.sessionId = sessionId;
    this.options = options;
  }

  connect() {
    if (this.closed || this.socket) return;
    this.options.onState(this.retries ? 'reconnecting' : 'connecting');
    try {
      console.info('[Accordel] WebSocket :', this.url);
      const socket = new WebSocket(this.url);
      socket.binaryType = 'arraybuffer';
      this.socket = socket;
      this.connectionTimer = window.setTimeout(() => {
        if (
          this.socket !== socket ||
          this.closed ||
          socket.readyState === WebSocket.OPEN
        )
          return;
        this.options.onError(`Connexion expirée après 20 s : ${this.url}`);
        socket.close();
      }, 20000);
      socket.onopen = () => {
        if (this.closed || this.socket !== socket) return;
        window.clearTimeout(this.connectionTimer);
        this.retries = 0;
        this.options.onState('connected');
        while (this.pending.length && socket.readyState === WebSocket.OPEN) {
          try {
            socket.send(this.pending[0]);
            this.pending.shift();
          } catch {
            socket.close();
            break;
          }
        }
      };
      socket.onmessage = ({ data }: MessageEvent) => {
        if (this.closed || this.socket !== socket) return;
        try {
          if (data instanceof ArrayBuffer) {
            this.options.onImage(this.frames.consume(data));
          } else if (typeof data === 'string') {
            const event = decodeDataAiMessage(data, this.sessionId);
            if (!event) return;
            if (event.type === 'visual') {
              this.frames.announce(event.analysisId, event.images);
              for (const meta of event.images) {
                if (meta.image_url)
                  this.options.onImage(
                    makeLinkedMoodboardImage(event.analysisId, meta, this.url),
                  );
              }
            }
            this.options.onEvent(event);
          }
        } catch (error) {
          this.options.onError(
            error instanceof Error
              ? error.message
              : 'Réponse Data/IA invalide.',
          );
        }
      };
      socket.onerror = () => {
        if (!this.closed)
          this.options.onError(
            'Connexion WebSocket indisponible : vérifie le serveur Data/IA.',
          );
      };
      socket.onclose = () => {
        if (this.closed || this.socket !== socket) return;
        window.clearTimeout(this.connectionTimer);
        this.socket = null;
        this.frames.reset();
        this.options.onError(
          `Connexion interrompue : ${this.url}. Les segments déjà envoyés ne sont pas confirmés par le serveur.`,
        );
        this.options.onState('reconnecting');
        const delay = Math.min(1000 * 2 ** Math.min(this.retries++, 4), 15000);
        this.retryTimer = window.setTimeout(() => this.connect(), delay);
      };
    } catch {
      this.options.onError(
        'Impossible d’ouvrir le WebSocket. Vérifie VITE_DATA_AI_WS_URL.',
      );
      this.options.onState('disconnected');
    }
  }

  sendTranscript(text: string): boolean {
    if (this.closed || !text.trim()) return false;
    const data = encodeSegment(
      this.sessionId,
      `${this.sessionId}-${++this.sequence}`,
      text,
    );
    if (this.socket?.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(data);
        return true;
      } catch {
        /* mettre en attente */
      }
    }
    if (this.pending.length >= 50) {
      this.options.onError(
        'File d’envoi pleine : ce segment n’a pas été transmis.',
      );
      return false;
    }
    this.pending.push(data);
    return true;
  }

  close() {
    this.closed = true;
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.connectionTimer);
    this.pending = [];
    this.frames.reset();
    if (this.socket) {
      this.socket.onopen =
        this.socket.onmessage =
        this.socket.onerror =
        this.socket.onclose =
          null;
      this.socket.close();
    }
    this.socket = null;
  }
}
