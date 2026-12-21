// Сессия пользователя: при старте пробуем обновить access-токен по refresh-cookie,
// затем держим профиль (GET /me) в TanStack Query. Роли с фронтенда — только для интерфейса,
// права всегда проверяет сервер (AGENTS.md, «Права»).
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, refreshSession, unwrap } from "@/shared/api/client";
import { readCsrfCookie, tokenStore } from "@/shared/api/tokenStore";
import type { Me, RegisterRequest } from "@/shared/api/types";

type SessionStatus = "loading" | "authenticated" | "guest";

interface SessionValue {
  status: SessionStatus;
  user: Me | null;
  login: (email: string, password: string) => Promise<Me>;
  /** Регистрация (FR-AUTH-01): сервер сразу выдаёт токены, пользователь входит. */
  register: (body: RegisterRequest) => Promise<Me>;
  logout: () => Promise<void>;
  /** Обновить профиль в контексте после PATCH /me. */
  setUser: (user: Me) => void;
  /** Перечитать GET /me (например, после подтверждения email). */
  refreshUser: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUserState] = useState<Me | null>(null);

  /**
   * Вход под другим пользователем (в том числе после выхода в той же вкладке): кэш запросов предыдущего
   * пользователя — его заказы, брифы, уведомления — не должен показаться новому. Чистим кэш до того,
   * как новый токен начнёт работать: запросы, отправленные прежним пользователем и вернувшиеся после
   * выхода, тоже не останутся в кэше.
   */
  const startSession = useCallback(
    (token: string, next: Me) => {
      queryClient.clear();
      tokenStore.set(token);
      setUserState(next);
      setStatus("authenticated");
    },
    [queryClient],
  );

  const setUser = useCallback((u: Me | null) => {
    setUserState(u);
    setStatus(u ? "authenticated" : "guest");
  }, []);

  useEffect(() => {
    let cancelled = false;
    refreshSession().then((session) => {
      if (!cancelled) setUser(session?.user ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [setUser]);

  // Если refresh-токен протух посреди работы, клиент сотрёт access-токен — выходим из сессии.
  // Кэш тоже чистим: иначе заказы и брифы прежнего пользователя останутся видны на открытых страницах
  // и достанутся тому, кто войдёт в этой вкладке следующим.
  // Только переход «был токен → нет токена»: при старте без сессии refreshSession тоже пишет null,
  // и чистить кэш с уже начатыми гостевыми запросами (каталог) тогда незачем.
  useEffect(() => {
    let hadToken = tokenStore.get() !== null;
    return tokenStore.subscribe(() => {
      const hasToken = tokenStore.get() !== null;
      if (hadToken && !hasToken) queryClient.clear();
      hadToken = hasToken;
      if (!hasToken) setUser(null);
    });
  }, [queryClient, setUser]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await unwrap(api.POST("/auth/login", { body: { email, password } }));
      startSession(res.access_token, res.user);
      return res.user;
    },
    [startSession],
  );

  const register = useCallback(
    async (body: RegisterRequest) => {
      const res = await unwrap(api.POST("/auth/register", { body }));
      startSession(res.access_token, res.user);
      return res.user;
    },
    [startSession],
  );

  const refreshUser = useCallback(async () => {
    if (!tokenStore.get()) return;
    try {
      setUser(await unwrap(api.GET("/me")));
    } catch {
      /* профиль останется прежним; ошибку сети покажет следующий запрос */
    }
  }, [setUser]);

  const logout = useCallback(async () => {
    try {
      await api.POST("/auth/logout", { params: { header: { "X-CSRF-Token": readCsrfCookie() } } });
    } finally {
      queryClient.clear();
      tokenStore.set(null);
      setUser(null);
    }
  }, [queryClient, setUser]);

  const value = useMemo<SessionValue>(
    () => ({ status, user, login, register, logout, setUser, refreshUser }),
    [status, user, login, register, logout, setUser, refreshUser],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession вызван вне SessionProvider");
  return ctx;
}

/** Для тестов и витрины: контекст с готовым значением. */
export const SessionContextForTests = SessionContext;
