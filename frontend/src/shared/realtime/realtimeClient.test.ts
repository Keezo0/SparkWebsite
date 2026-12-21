import { backoffDelay, RealtimeClient } from "./realtimeClient";

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  closed = false;
  onopen: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  drop() {
    this.readyState = 3;
    this.onclose?.(new CloseEvent("close"));
  }
  emit(event: object) {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(event) }));
  }
}

const last = () => FakeSocket.all.at(-1)!;
const makeClient = () => new RealtimeClient((url) => new FakeSocket(url), () => "ws://test/api/v1/ws");

beforeEach(() => {
  FakeSocket.all = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("backoffDelay — нарастающая задержка переподключения", () => {
  it("1 с, 2 с, 4 с … не больше 30 с", () => {
    const noJitter = () => 0;
    expect([0, 1, 2, 3, 4, 5, 10].map((n) => backoffDelay(n, noJitter))).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  });
  it("разброс до 30%", () => {
    expect(backoffDelay(0, () => 1)).toBe(1300);
    expect(backoffDelay(10, () => 1)).toBe(39000);
  });
});

describe("RealtimeClient", () => {
  it("одно соединение на все комнаты; подписка после открытия", () => {
    const rt = makeClient();
    rt.subscribe("lot:1", {});
    rt.subscribe("lot:2", {});
    expect(FakeSocket.all).toHaveLength(1);
    last().open();
    expect(last().sent).toEqual([
      { action: "subscribe", room: "lot:1" },
      { action: "subscribe", room: "lot:2" },
    ]);
  });

  it("событие доходит только до подписчиков своей комнаты", () => {
    const rt = makeClient();
    const a = vi.fn();
    const b = vi.fn();
    rt.subscribe("lot:1", { onEvent: a });
    rt.subscribe("lot:2", { onEvent: b });
    last().open();
    last().emit({ type: "bid_placed", room: "lot:1", at: "", data: {} });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("второй подписчик той же комнаты не шлёт subscribe повторно, отписка последнего закрывает сокет", () => {
    const rt = makeClient();
    const off1 = rt.subscribe("lot:1", {});
    last().open();
    const off2 = rt.subscribe("lot:1", {});
    expect(last().sent).toHaveLength(1);
    off1();
    expect(last().sent).toHaveLength(1);
    off2();
    expect(last().sent.at(-1)).toEqual({ action: "unsubscribe", room: "lot:1" });
    expect(last().closed).toBe(true);
  });

  it("после обрыва переподключается с задержкой, заново подписывается и просит перечитать REST", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const rt = makeClient();
    const onResync = vi.fn();
    rt.subscribe("lot:1", { onResync });
    last().open();
    expect(onResync).not.toHaveBeenCalled(); // первое подключение — не resync

    last().drop();
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(999);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all).toHaveLength(2);

    // Вторая попытка тоже не удалась — ждём уже 2 с.
    last().drop();
    vi.advanceTimersByTime(1999);
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all).toHaveLength(3);

    last().open();
    expect(last().sent).toEqual([{ action: "subscribe", room: "lot:1" }]);
    expect(onResync).toHaveBeenCalledTimes(1);

    // Успешное подключение сбрасывает задержку.
    last().drop();
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(4);
    vi.restoreAllMocks();
  });

  it("без подписчиков не переподключается", () => {
    const rt = makeClient();
    const off = rt.subscribe("lot:1", {});
    last().open();
    off();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("reconnectNow пересоздаёт соединение (вход/выход) и перечитывает данные", () => {
    const rt = makeClient();
    const onResync = vi.fn();
    rt.subscribe("lot:1", { onResync });
    const first = last();
    first.open();
    rt.reconnectNow();
    expect(first.closed).toBe(true);
    expect(FakeSocket.all).toHaveLength(2);
    last().open();
    expect(onResync).toHaveBeenCalledTimes(1);
  });
});

describe("RealtimeClient.reconnectIfDown — событие online", () => {
  it("живое соединение не трогает", () => {
    const rt = makeClient();
    rt.subscribe("lot:1", {});
    last().open();
    rt.reconnectIfDown();
    expect(FakeSocket.all).toHaveLength(1);
    expect(last().closed).toBe(false);
  });

  it("после обрыва переподключается сразу, не дожидаясь таймера", () => {
    const rt = makeClient();
    rt.subscribe("lot:1", {});
    last().open();
    last().drop();
    rt.reconnectIfDown();
    expect(FakeSocket.all).toHaveLength(2);
  });
});
