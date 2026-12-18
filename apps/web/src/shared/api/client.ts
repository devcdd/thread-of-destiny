import { TROUBLE_TEXT } from "@/shared/lib/errorText";
import { storage } from "@/shared/lib/storage";
/** 개발 모드 테스트 계정. solo1, solo2는 상대가 없는 새 사람이라 닉네임 설정과 초대를 시험한다 */
export type TDevKey = "male" | "female" | "solo1" | "solo2";

export interface ISession {
  accessToken: string;
  refreshToken: string;
  /** 테스트용 남자, 여자 모드로 들어왔을 때만 있다 */
  devKey?: TDevKey;
}

const SESSION_KEY = "tod.session";

export const loadSession = () => storage.getJson<ISession>(SESSION_KEY);

// 저장소를 못 쓰는 환경에서는 새로 고치면 다시 로그인한다.
export const saveSession = (session: ISession | undefined) => storage.setJson(SESSION_KEY, session);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const NETWORK_ERROR = "인터넷 연결을 확인하고 다시 해 주세요";

/** fetch 자체가 실패하면 브라우저마다 다른 영어 문구("Load failed" 등)가 떠서 status 0의 ApiError로 바꾼다 */
export const send = (input: string, init?: RequestInit) =>
  fetch(input, init).catch((reason: unknown) => {
    if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
    throw new ApiError(0, NETWORK_ERROR);
  });

/**
 * 서버가 JSON 문구 없이 실패를 돌려줄 때의 문구. 배포 중에 프록시가 HTML로 답한 502나, 업로드 한도를 넘겨 nginx가 막은 413이 그렇다.
 * 상태 코드는 사용자가 할 일을 알려 주지 않아서 문구에 넣지 않는다
 */
export const fallbackErrorText = (status: number) =>
  status === 413 ? "파일이 너무 커요. 더 작은 파일로 다시 해 주세요" : status === 429 ? "너무 자주 했어요. 잠시 후 다시 해 주세요" : TROUBLE_TEXT;

export const parse = async <T>(res: Response): Promise<T> => {
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: unknown };
  if (!res.ok) throw new ApiError(res.status, typeof data.error === "string" && data.error.trim() ? data.error : fallbackErrorText(res.status));
  return data as T;
};

export const post = <T>(path: string, body: unknown) =>
  send(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(res => parse<T>(res));

const sessionClearedListeners = new Set<() => void>();

/** refresh token이 거절돼 세션을 지웠을 때 부른다. queries.ts가 me를 다시 받게 등록한다(api.ts가 queries.ts를 import하면 순환이 생긴다) */
export const onSessionCleared = (listener: () => void) => {
  sessionClearedListeners.add(listener);
  return () => void sessionClearedListeners.delete(listener);
};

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
    } catch (reason) {
      // 서버가 refresh token을 거절했을 때만 로그아웃한다. 연결이 끊겼거나 서버 오류면 세션을 둔 채 실패만 알린다.
      if (!(reason instanceof ApiError && reason.status >= 400 && reason.status < 500)) throw reason;
      saveSession(undefined);
      sessionClearedListeners.forEach(listener => listener());
      return undefined;
    } finally {
      refreshing = undefined;
    }
  })();
  return refreshing;
};

// 이 화면(탭이나 앱 창 하나)의 이름. 서버가 이 화면에서 쓴 변경을 이 화면에는 다시 알리지 않는 데 쓴다(server/internal/core/changes.go).
const CLIENT_ID = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");

export const authorized = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const sendWith = (session: ISession | undefined) =>
    send(path, {
      ...init,
      headers: {
        ...(init.body && !(init.body instanceof Blob) ? { "Content-Type": "application/json" } : {}),
        ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        "X-Client-Id": CLIENT_ID,
        ...init.headers,
      },
    });
  const res = await sendWith(loadSession());
  if (res.status !== 401) return res;
  const session = await refreshSession();
  if (!session) throw new ApiError(401, "다시 로그인해 주세요");
  return sendWith(session);
};

export const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => parse<T>(await authorized(path, init));
