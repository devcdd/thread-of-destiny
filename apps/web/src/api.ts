export interface IUser {
  id: string;
  nickname: string;
  /** 서버 기준 경로다. 이미지가 없으면 null */
  avatarUrl: string | null;
}

export interface IMe {
  user: IUser;
  partner: IUser | null;
  couple: { startedOn: string } | null;
  passes: { granted: number; used: number; left: number } | null;
  /** 한국 시간 기준 오늘(YYYY-MM-DD) */
  today: string;
}

export interface IComment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface IEntry {
  id: string;
  authorId: string;
  day: string;
  body: string;
  late: boolean;
  createdAt: string;
  updatedAt: string;
  editable: boolean;
  comments: IComment[];
}

export interface IDay {
  day: string;
  mine: IEntry | null;
  partner: IEntry | null;
}

export interface ICalendarDay {
  day: string;
  mine: boolean;
  partner: boolean;
}

export interface IProviders {
  apple: boolean;
  kakao: boolean;
  dev: boolean;
}

export type TDevKey = "male" | "female";

interface ISession {
  accessToken: string;
  refreshToken: string;
  /** 테스트용 남자, 여자 모드로 들어왔을 때만 있다 */
  devKey?: TDevKey;
}

const SESSION_KEY = "tod.session";

export const loadSession = (): ISession | undefined => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as ISession) : undefined;
  } catch {
    return undefined;
  }
};

const saveSession = (session: ISession | undefined) => {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // 저장소를 못 쓰는 환경에서는 새로 고치면 다시 로그인한다.
  }
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const parse = async <T>(res: Response): Promise<T> => {
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? `요청이 실패했습니다 (${res.status})`);
  return data as T;
};

const post = <T>(path: string, body: unknown) =>
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(res => parse<T>(res));

// access token이 만료되면 refresh token으로 한 번만 바꿔 다시 부른다. 동시에 여러 요청이 만료돼도 바꾸기는 한 번만 한다.
let refreshing: Promise<ISession | undefined> | undefined;

const refreshSession = () => {
  refreshing ??= (async () => {
    const current = loadSession();
    if (!current) return undefined;
    try {
      const next = await post<ISession>("/api/auth/refresh", { refreshToken: current.refreshToken });
      const session = { ...next, devKey: current.devKey };
      saveSession(session);
      return session;
    } catch {
      saveSession(undefined);
      return undefined;
    } finally {
      refreshing = undefined;
    }
  })();
  return refreshing;
};

export const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const send = (session: ISession | undefined) =>
    fetch(path, {
      ...init,
      headers: {
        ...(init.body && !(init.body instanceof Blob) ? { "Content-Type": "application/json" } : {}),
        ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        ...init.headers,
      },
    });
  let res = await send(loadSession());
  if (res.status === 401) {
    const session = await refreshSession();
    if (!session) throw new ApiError(401, "다시 로그인해 주세요");
    res = await send(session);
  }
  return parse<T>(res);
};

export const getProviders = () => request<IProviders>("/api/auth/providers");

export const devSignIn = async (key: TDevKey) => {
  const session = await post<ISession>("/api/auth/dev", { key });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken, devKey: key });
};

export const signOut = async () => {
  const session = loadSession();
  saveSession(undefined);
  if (session) await post("/api/auth/signout", { refreshToken: session.refreshToken }).catch(() => undefined);
};

export const getMe = () => request<IMe>("/api/me");

export const updateNickname = (nickname: string) =>
  request<IUser>("/api/me", { method: "PATCH", body: JSON.stringify({ nickname }) });

export const uploadAvatar = (image: Blob) =>
  request<IUser>("/api/me/avatar", { method: "PUT", body: image, headers: { "Content-Type": image.type } });

export const deleteAvatar = () => request<IUser>("/api/me/avatar", { method: "DELETE" });

export const getCalendar = (month: string) =>
  request<{ days: ICalendarDay[] }>(`/api/calendar?month=${month}`).then(({ days }) => days);

export const getDay = (day: string) => request<IDay>(`/api/days/${day}`);

export const saveEntry = (day: string, body: string) =>
  request<IEntry>(`/api/days/${day}`, { method: "PUT", body: JSON.stringify({ body }) });

export const addComment = (entryId: string, body: string) =>
  request<IComment>(`/api/entries/${entryId}/comments`, { method: "POST", body: JSON.stringify({ body }) });
