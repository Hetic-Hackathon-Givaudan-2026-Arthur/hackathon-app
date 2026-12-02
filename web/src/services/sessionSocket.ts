import { DATA_AI_WS_URL } from './dataAiSocket.ts';
import {
  MAX_SNAPSHOT,
  sessionSocketUrl,
  snapshotChunks,
  SnapshotReceiver,
  snapshotPatch,
  SNAPSHOT_CHUNK,
} from './sessionProtocol.ts';
import type { ChoiceAction, SpeechMessage } from './liveShare.ts';
import type { ShareSnapshot } from '../types/moodboard.ts';

export type ChoiceDelivery = {
  requestId: string;
  state: 'pending' | 'applied' | 'failed';
  message?: string;
};
export type SessionState = 'connecting' | 'ready' | 'waiting' | 'disconnected';
type Options = {
  roomId: string;
  ownerKey?: string;
  onState: (state: SessionState) => void;
  onMessage?: (message: Record<string, unknown>) => void;
  onSnapshot?: (snapshot: ShareSnapshot) => void;
  onError?: (message: string) => void;
  onChoiceDelivery?: (delivery: ChoiceDelivery) => void;
};

/** One authoritative commercial; any local or remote client joins by invitation.
 * Full state for joins/reconnects; changed fields only during a live session.
 */
export class SessionSocket {
  private readonly options: Options;
  private socket: WebSocket | null = null;
  private closed = false;
  private ready = false;
  private retries = 0;
  private connectTimer: number | undefined;
  private choiceTimer: number | undefined;
  private pendingChoice: { action: ChoiceAction; deadline: number } | null =
    null;
  private hostOnline = false;
  private receivedSnapshot: ShareSnapshot | null = null;
  private readonly clientId = Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
  private retryTimer: number | undefined;
  private heartbeat: number | undefined;
  private timeout: number | undefined;
  private flushTimer: number | undefined;
  private lastSeen = 0;
  private receiver = new SnapshotReceiver();
  private latest: ShareSnapshot | null = null;
  private dirty = false;
  private delta = false;
  private lastSent: ShareSnapshot | null = null;

  constructor(options: Options) {
    this.options = options;
  }

  connect() {
    if (this.closed || this.socket || this.connectTimer !== undefined) return;
    // StrictMode runs effect setup/cleanup/setup synchronously in development.
    // Do not open a real socket for a mount that was already disposed.
    this.connectTimer = window.setTimeout(() => {
      this.connectTimer = undefined;
      this.open();
    }, 0);
  }

  private open() {
    if (this.closed || this.socket) return;
    this.options.onState('connecting');
    let socket: WebSocket;
    try {
      socket = new WebSocket(
        sessionSocketUrl(DATA_AI_WS_URL, window.location.href),
      );
    } catch {
      this.options.onError?.('URL du partage invalide.');
      this.options.onState('disconnected');
      return;
    }
    this.socket = socket;
    this.timeout = window.setTimeout(() => {
      if (!this.ready && this.socket === socket) socket.close();
    }, 15000);
    socket.onopen = () => {
      if (this.closed || this.socket !== socket) return;
      this.lastSeen = Date.now();
      socket.send(
        JSON.stringify({
          type: 'join',
          roomId: this.options.roomId,
          role: this.options.ownerKey ? 'commercial' : 'client',
          delta: true,
          ...(this.options.ownerKey
            ? { ownerKey: this.options.ownerKey }
            : { clientId: this.clientId, choiceReceipts: true }),
        }),
      );
    };
    socket.onmessage = ({ data }) => {
      if (this.closed || this.socket !== socket || typeof data !== 'string')
        return;
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object') return;
      this.lastSeen = Date.now();
      if (message.type === 'ready') {
        if (this.ready) return;
        this.ready = true;
        this.delta = message.delta === true;
        this.lastSent = null;
        this.retries = 0;
        window.clearTimeout(this.timeout);
        this.options.onState('ready');
        this.heartbeat = window.setInterval(() => {
          if (Date.now() - this.lastSeen > 45000) socket.close();
          else if (
            socket.readyState === WebSocket.OPEN &&
            socket.bufferedAmount < 1024 * 1024
          )
            socket.send(JSON.stringify({ type: 'ping' }));
        }, 10000);
        this.dirty = !!this.latest;
        this.scheduleFlush();
      } else if (message.type === 'waiting') {
        this.options.onState('waiting');
      } else if (message.type === 'error') {
        this.options.onError?.(
          typeof message.message === 'string'
            ? message.message
            : 'Erreur du partage.',
        );
      } else if (
        typeof message.type === 'string' &&
        message.type.startsWith('snapshot-')
      ) {
        const snapshot = this.receiver.receive(message);
        if (snapshot) {
          this.receivedSnapshot = snapshot;
          this.reconcileChoice(snapshot);
          this.options.onSnapshot?.(snapshot);
        }
      } else {
        if (
          message.type === 'presence' &&
          typeof message.hostOnline === 'boolean'
        ) {
          this.hostOnline = message.hostOnline;
          if (this.hostOnline) this.tryChoice();
        }
        if (
          message.type === 'choice-receipt' &&
          message.requestId === this.pendingChoice?.action.requestId &&
          message.status === 'rejected'
        ) {
          this.finishChoice(
            'failed',
            'Choix refusé par le serveur : rechargez les deux interfaces et réessayez.',
          );
        }
        // A forwarding receipt is not an application acknowledgement. Only the
        // authoritative snapshot can confirm that a choice reached the board.
        this.options.onMessage?.(message);
      }
    };
    socket.onclose = ({ code }) => {
      if (this.closed || this.socket !== socket) return;
      this.clearTimers();
      this.socket = null;
      this.ready = false;
      this.receiver.reset();
      this.hostOnline = false;
      this.receivedSnapshot = null;
      this.lastSent = null;
      this.options.onState(code === 4004 ? 'waiting' : 'disconnected');
      if (code === 1008 || code === 4001) {
        this.options.onError?.('Accès à l’atelier refusé ou remplacé.');
        return;
      }
      const delay = Math.min(1000 * 2 ** Math.min(this.retries++, 3), 8000);
      this.retryTimer = window.setTimeout(() => this.connect(), delay);
    };
    socket.onerror = () => {
      /* onclose handles reconnect */
    };
  }

  publish(snapshot: ShareSnapshot) {
    if (!this.options.ownerKey || this.closed) return;
    this.latest = snapshot;
    this.dirty = true;
    this.scheduleFlush();
  }

  private scheduleFlush() {
    if (!this.ready || !this.dirty || this.flushTimer !== undefined) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = undefined;
      this.flush();
    }, 60);
  }

  private flush() {
    const socket = this.socket;
    if (
      !this.ready ||
      socket?.readyState !== WebSocket.OPEN ||
      !this.latest ||
      !this.dirty
    )
      return;
    if (socket.bufferedAmount > 1024 * 1024) {
      this.scheduleFlush();
      return;
    }
    const text = JSON.stringify(this.latest);
    this.dirty = false;
    if (text.length > MAX_SNAPSHOT) {
      this.options.onError?.(
        'Composition trop volumineuse pour le partage (64 Mo maximum).',
      );
      return;
    }
    try {
      const patch =
        this.delta && this.lastSent
          ? JSON.stringify({
              type: 'snapshot-patch',
              changes: snapshotPatch(this.lastSent, this.latest),
            })
          : '';
      if (patch && patch.length <= SNAPSHOT_CHUNK) socket.send(patch);
      else {
        socket.send(JSON.stringify({ type: 'snapshot-begin' }));
        for (const data of snapshotChunks(text))
          socket.send(JSON.stringify({ type: 'snapshot-chunk', data }));
        socket.send(JSON.stringify({ type: 'snapshot-end' }));
      }
      this.lastSent = this.latest;
    } catch {
      socket.close();
    }
  }

  send(action: ChoiceAction | SpeechMessage): boolean {
    if (action.type === 'choice' || action.type === 'choice-dismiss')
      return this.queueChoice(action);
    if (
      this.options.ownerKey ||
      !this.ready ||
      this.socket?.readyState !== WebSocket.OPEN
    )
      return false;
    try {
      this.socket.send(JSON.stringify(action));
      return true;
    } catch {
      this.socket.close();
      return false;
    }
  }

  private queueChoice(action: ChoiceAction): boolean {
    if (this.closed || this.options.ownerKey || this.pendingChoice)
      return false;
    this.pendingChoice = { action, deadline: Date.now() + 20000 };
    this.options.onChoiceDelivery?.({
      requestId: action.requestId,
      state: 'pending',
    });
    this.tryChoice();
    return true;
  }

  private finishChoice(state: 'applied' | 'failed', message?: string) {
    const pending = this.pendingChoice;
    if (!pending) return;
    this.pendingChoice = null;
    window.clearTimeout(this.choiceTimer);
    this.choiceTimer = undefined;
    this.options.onChoiceDelivery?.({
      requestId: pending.action.requestId,
      state,
      message,
    });
  }

  private reconcileChoice(snapshot: ShareSnapshot) {
    const pending = this.pendingChoice;
    if (!pending) return;
    const action = pending.action;
    if (
      snapshot.interaction?.request?.requestId === action.requestId &&
      snapshot.status !== 'finished'
    )
      return;
    const choice = snapshot.interaction?.choices[action.categoryId];
    const decision = snapshot.interaction?.lastDecision;
    const applied =
      decision?.requestId === action.requestId
        ? decision.categoryId === action.categoryId &&
          (action.type === 'choice-dismiss'
            ? decision.dismissed
            : !decision.dismissed && decision.optionId === action.optionId)
        : action.type === 'choice' &&
          action.optionId !== null &&
          choice?.option.id === action.optionId;
    this.finishChoice(
      applied ? 'applied' : 'failed',
      applied
        ? undefined
        : 'Ce moment de choix a été fermé sans appliquer cette sélection.',
    );
  }

  private tryChoice() {
    window.clearTimeout(this.choiceTimer);
    this.choiceTimer = undefined;
    const pending = this.pendingChoice;
    if (!pending || this.closed) return;
    if (Date.now() >= pending.deadline) {
      this.finishChoice(
        'failed',
        'Le choix n’a pas été ajouté au moodboard. Réessayez.',
      );
      return;
    }
    if (this.receivedSnapshot) this.reconcileChoice(this.receivedSnapshot);
    if (!this.pendingChoice) return;
    const socket = this.socket;
    if (
      this.ready &&
      this.hostOnline &&
      this.receivedSnapshot?.interaction?.request?.requestId ===
        pending.action.requestId &&
      socket?.readyState === WebSocket.OPEN &&
      socket.bufferedAmount < 1024 * 1024
    ) {
      try {
        socket.send(JSON.stringify(pending.action));
      } catch {
        socket.close();
      }
    }
    // Retrying the same nonce is safe: the commercial applies it at most once.
    this.choiceTimer = window.setTimeout(() => this.tryChoice(), 1200);
  }

  private clearTimers() {
    window.clearTimeout(this.timeout);
    window.clearTimeout(this.connectTimer);
    this.connectTimer = undefined;
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.flushTimer);
    window.clearInterval(this.heartbeat);
    this.flushTimer = undefined;
  }

  close() {
    this.closed = true;
    this.ready = false;
    window.clearTimeout(this.choiceTimer);
    this.pendingChoice = null;
    this.clearTimers();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      if (socket.readyState === WebSocket.CONNECTING) {
        // A disposed handshake can finish then close without a misleading error.
        const timer = window.setTimeout(() => socket.close(), 15000);
        socket.onopen = () => {
          window.clearTimeout(timer);
          socket.close();
        };
        socket.onclose = () => window.clearTimeout(timer);
      } else socket.close();
    }
    this.latest = null;
    this.lastSent = null;
    this.receiver.reset();
  }
}
