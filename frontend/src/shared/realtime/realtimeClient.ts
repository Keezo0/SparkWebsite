// Один WebSocket на вкладку (SPEC 6.4). Источник истины — REST: событие лишь сообщает, что данные
// изменились, и подписчик инвалидирует свой запрос TanStack Query. После обрыва клиент переподключается
// с нарастающей задержкой, заново подписывается на комнаты и просит подписчиков перечитать данные
// по REST (onResync), потому что за время обрыва события могли потеряться (FR-AUC-06).
import { tokenStore } from "@/shared/api/tokenStore";
import type { RealtimeEvent } from "@/shared/api/types";

export interface RoomListener {
  onEvent?: (event: RealtimeEvent) => void;
  /** Соединение восстановилось после обрыва — перечитайте состояние по REST. */
  onResync?: () => void;
}

type SocketLike = Pick<WebSocket, "send" | "close" | "readyState"> & {
  onopen: ((ev: Event) => void) | null;
  onclose: ((ev: CloseEvent) => void) | null;
  onmessage: ((ev: MessageEvent) => void) | null;
  onerror: ((ev: Event) => void) | null;
};

const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;

/** Задержка перед попыткой №attempt (с 0): 1 с, 2 с, 4 с … до 30 с, плюс до 30% случайного разброса. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
  return Math.round(base + base * 0.3 * random());
}

export function defaultSocketUrl(): string {
  const { protocol, host } = window.location;
  const url = new URL(`${protocol === "https:" ? "wss:" : "ws:"}//${host}/api/v1/ws`);
  const token = tokenStore.get();
  // Браузер не умеет ставить заголовки в WebSocket — токен идёт в query (openapi.yaml, /ws).
  if (token) url.searchParams.set("access_token", token);
  return url.toString();
}

export class RealtimeClient {
  private socket: SocketLike | null = null;
  private readonly rooms = new Map<string, Set<RoomListener>>();
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  /** Было ли соединение до текущего: только тогда после open нужен resync. */
  private hadConnection = false;

  constructor(
    private readonly createSocket: (url: string) => SocketLike = (url) => new WebSocket(url),
    private readonly url: () => string = defaultSocketUrl,
  ) {}

  /** Подписаться на комнату (`lot:{id}`, `order:{id}`). Возвращает функцию отписки. */
  subscribe(room: string, listener: RoomListener): () => void {
    let listeners = this.rooms.get(room);
    if (!listeners) {
      listeners = new Set();
      this.rooms.set(room, listeners);
      this.send({ action: "subscribe", room });
    }
    listeners.add(listener);
    this.ensureConnected();

    return () => {
      const set = this.rooms.get(room);
      if (!set) return;
      set.delete(listener);
      if (set.size === 0) {
        this.rooms.delete(room);
        this.send({ action: "unsubscribe", room });
        if (this.rooms.size === 0) this.disconnect();
      }
    };
  }

  /** Пересоздать соединение — например, после входа или выхода (другой access_token). */
  reconnectNow(): void {
    if (this.rooms.size === 0) return;
    this.dropSocket();
    this.attempt = 0;
    this.connect();
  }

  /** Сеть вернулась: если соединение живо — ничего не делаем, иначе переподключаемся сразу, не дожидаясь таймера. */
  reconnectIfDown(): void {
    if (this.socket && this.socket.readyState <= 1 /* CONNECTING или OPEN */) return;
    this.reconnectNow();
  }

  private ensureConnected() {
    if (!this.socket && this.reconnectTimer === undefined) this.connect();
  }

  private connect() {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    let socket: SocketLike;
    try {
      socket = this.createSocket(this.url());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.onopen = () => {
      this.attempt = 0;
      for (const room of this.rooms.keys()) this.send({ action: "subscribe", room });
      if (this.hadConnection) this.rooms.forEach((set) => set.forEach((l) => l.onResync?.()));
      this.hadConnection = true;
    };
    socket.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      let event: RealtimeEvent;
      try {
        event = JSON.parse(ev.data) as RealtimeEvent;
      } catch {
        return;
      }
      this.rooms.get(event.room)?.forEach((l) => l.onEvent?.(event));
    };
    socket.onerror = () => {
      /* за ошибкой всегда следует close — переподключение там */
    };
    socket.onclose = () => {
      if (this.socket !== socket) return; // закрыли сами
      this.socket = null;
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (this.rooms.size === 0) return;
    this.hadConnection = true; // после любого обрыва события могли потеряться
    const delay = backoffDelay(this.attempt);
    this.attempt += 1;
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  private send(message: { action: "subscribe" | "unsubscribe"; room: string }) {
    if (this.socket && this.socket.readyState === 1 /* OPEN */) this.socket.send(JSON.stringify(message));
  }

  private dropSocket() {
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onclose = null;
      socket.close();
    }
  }

  private disconnect() {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    this.dropSocket();
    this.attempt = 0;
    this.hadConnection = false;
  }
}

export const realtime = new RealtimeClient();

// Сменился пользователь (вход/выход/обновление токена после истечения) — переподключаемся с новым токеном.
let lastToken = tokenStore.get();
tokenStore.subscribe(() => {
  const token = tokenStore.get();
  if (token === lastToken) return;
  // Обновление токена у того же пользователя не требует переподключения — сервер проверяет токен при входе.
  const identityChanged = !lastToken || !token;
  lastToken = token;
  if (identityChanged) realtime.reconnectNow();
});

if (typeof window !== "undefined") {
  // Сеть вернулась — не ждём таймер.
  window.addEventListener("online", () => realtime.reconnectIfDown());
}
