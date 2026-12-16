import { lastLoginMethod } from "./loginMethod";
import type { IMark, IRichText } from "./richText";
import type { TTravelerId } from "./travel";

export interface IUser {
  id: string;
  nickname: string;
  /** 서버 기준 경로다. 이미지가 없으면 null */
  avatarUrl: string | null;
  /** #rrggbb. 고르지 않았으면 null */
  color: string | null;
  /** 탈퇴를 신청했으면 계정과 기록이 완전히 지워지는 날(YYYY-MM-DD). 예전 서버는 보내지 않는다 */
  leavingOn?: string | null;
  /** 상대가 탈퇴해서 연결이 끊기고 함께 쓴 기록이 지워진 날(YYYY-MM-DD). 예전 서버는 보내지 않는다 */
  partnerLeftOn?: string | null;
  /** 생일(YYYY-MM-DD). 등록하지 않았으면 null이고 예전 서버는 보내지 않는다 */
  birthday?: string | null;
}

/** 등록한 위치. 좌표는 서버가 소수 넷째 자리(약 11m)까지 줄여 둔 값이고, 예전 서버는 보내지 않는다 */
export interface ILocation {
  label: string;
  lat?: number;
  lng?: number;
}

export interface IMe {
  user: IUser;
  partner: IUser | null;
  couple: { startedOn: string } | null;
  passes: { granted: number; used: number; left: number } | null;
  /** 한국 시간 기준 오늘(YYYY-MM-DD) */
  today: string;
  /** 내가 아직 답하지 않은 정하자 질문 수 */
  waitingQuestions: number;
  /** 설정에서 끈 알림 종류. 예전 서버는 보내지 않는다 */
  pushMuted?: TPushKind[];
  /** 살금살금 모드. 켜 두면 내가 무엇을 해도 상대에게 푸시가 가지 않는다. 예전 서버는 보내지 않는다 */
  quietMode?: boolean;
  /** 내 위치와 상대 위치. 등록하지 않았거나 예전 서버면 없다 */
  location?: ILocation | null;
  partnerLocation?: ILocation | null;
  /** 두 사람 모두 위치를 등록했을 때만 있는 둘 사이 거리(km) */
  distanceKm?: number | null;
  /** 어드민 화면을 열 수 있는 계정인지. 예전 서버는 보내지 않는다 */
  isAdmin?: boolean;
}

/** 주소 검색 결과 한 곳 */
export interface IPlace {
  label: string;
  /** 도로명 주소. 없으면 빈 문자열 */
  address: string;
  lat: number;
  lng: number;
  /** 찾을 때 보낸 내 위치에서 떨어진 거리(m). 위치를 보내 가게 이름으로 찾은 곳에만 있다 */
  distanceM?: number;
}

/** grant는 운영자 지급 알림이라 설정에서 끄는 목록에는 없다 */
export type TPushKind = "poke" | "question" | "answer" | "diary" | "comment" | "like" | "schedule" | "chat" | "reminder" | "gift" | "pet" | "map" | "flag" | "grant" | "bucket" | "food";

export interface IComment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  /** 고친 적이 없으면 null */
  editedAt: string | null;
  /** 음성 댓글이면 있고 body는 비어 있다. 음성 댓글은 고칠 수 없다. wave는 재생 줄에 그릴 파형이고 voice.ts의 decodeWave로 푼다 */
  voice: { url: string; durationMs: number; wave?: string } | null;
  /** 댓글 쓴 사람의 상대가 하트를 눌렀는지. 내 댓글에는 누를 수 없다 */
  liked: boolean;
}

export interface IPhoto {
  id: string;
  /** 긴 변 1600px */
  url: string;
  /** 긴 변 480px */
  thumbUrl: string;
  width: number;
  height: number;
}

export interface IEntry {
  id: string;
  authorId: string;
  day: string;
  body: string;
  /** 본문 구간에 건 서식 */
  marks: IMark[];
  late: boolean;
  createdAt: string;
  updatedAt: string;
  editable: boolean;
  comments: IComment[];
  photos: IPhoto[];
  /** 두 사람이 누른 좋아요를 더한 수 */
  likes: number;
  /** 그중 내가 누른 수 */
  myLikes: number;
  /** 글을 그날 처음 남겨서 새로 받은 실타래. 저장 응답에만 있다 */
  pointsEarned?: number;
  /** 기념일 피버타임으로 실타래를 더 받았으면 그 기념일 이름(예: 300일) */
  feverTitle?: string;
}

export interface IEntryDraft {
  body: string;
  marks: IMark[];
  savedAt: string;
}

export interface IDay {
  day: string;
  mine: IEntry | null;
  partner: IEntry | null;
  /** 남기기 전에 임시저장한 내 글. 상대에게는 오지 않는다 */
  myDraft: IEntryDraft | null;
  /** 글에 붙이려고 미리 올려 둔 내 사진. 예전 서버면 없다 */
  myDraftPhotos?: IPhoto[];
}

export interface ICalendarDay {
  day: string;
  mine: boolean;
  partner: boolean;
}

export interface IProviders {
  apple: boolean;
  /** 웹의 카카오 로그인(REST) */
  kakao: boolean;
  /** 앱의 네이티브 카카오 로그인 */
  kakaoNative: boolean;
  dev: boolean;
  /** 이메일 로그인. 예전 서버는 보내지 않는다 */
  email?: boolean;
}

/** 개발 모드 테스트 계정. solo1, solo2는 상대가 없는 새 사람이라 닉네임 설정과 초대를 시험한다 */
export type TDevKey = "male" | "female" | "solo1" | "solo2";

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

const NETWORK_ERROR = "인터넷 연결을 확인하고 다시 해 주세요";

/** fetch 자체가 실패하면 브라우저마다 다른 영어 문구("Load failed" 등)가 떠서 status 0의 ApiError로 바꾼다 */
const send = (input: string, init?: RequestInit) =>
  fetch(input, init).catch((reason: unknown) => {
    if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
    throw new ApiError(0, NETWORK_ERROR);
  });

const parse = async <T>(res: Response): Promise<T> => {
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? `요청이 실패했습니다 (${res.status})`);
  return data as T;
};

const post = <T>(path: string, body: unknown) =>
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

// 이 화면(탭이나 앱 창 하나)의 이름. 서버가 이 화면에서 쓴 변경을 이 화면에는 다시 알리지 않는 데 쓴다(server/changes.go).
const CLIENT_ID = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");

const authorized = async (path: string, init: RequestInit = {}): Promise<Response> => {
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

export const getProviders = () => request<IProviders>("/api/auth/providers");

/** 이 화면 말고 다른 곳에서 우리 커플의 데이터가 바뀐 횟수를 영역별로 센 번호. boot는 서버가 켜진 시각이라, 달라지면 번호를 새로 세기 시작한 것이다 */
export interface IChanges {
  boot: number;
  revs: Record<string, number>;
}

export const getChanges = () => request<IChanges>("/api/changes");

/** 변경 번호를 SSE로 받는 연결을 연다. EventSource는 Authorization 헤더를 못 붙여서 fetch로 열고 본문을 직접 읽는다(changes.ts) */
export const openChangesStream = (signal: AbortSignal) => authorized("/api/changes/stream", { signal, headers: { Accept: "text/event-stream" } });

/** 카카오 로그인을 마친 뒤 code와 PKCE verifier를 세션으로 바꾼다 */
export const exchangeKakaoCode = async (code: string, codeVerifier: string) => {
  const session = await post<ISession>("/api/auth/kakao/exchange", { code, codeVerifier });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("kakao");
};

/** 앱이 카카오 SDK로 받은 액세스 토큰을 세션으로 바꾼다 */
export const kakaoNativeSignIn = async (accessToken: string) => {
  const session = await post<ISession>("/api/auth/kakao/native", { accessToken });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("kakao");
};

export const devSignIn = async (key: TDevKey) => {
  const session = await post<ISession>("/api/auth/dev", { key });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken, devKey: key });
};

export const emailSignIn = async (email: string, password: string) => {
  const session = await post<ISession>("/api/auth/email", { email, password });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("email");
};

export const appleSignIn = async (idToken: string, nonce: string, code?: string) => {
  const session = await post<ISession>("/api/auth/apple", { idToken, nonce, code });
  saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken });
  lastLoginMethod.set("apple");
};

export const signOut = async () => {
  const session = loadSession();
  saveSession(undefined);
  if (session) await post("/api/auth/signout", { refreshToken: session.refreshToken }).catch(() => undefined);
};

/** 홈 화면 위젯이 쓸 토큰을 새로 받는다. 이 토큰으로는 위젯 요약을 읽고 콕 찌르기만 할 수 있다 */
export const issueWidgetToken = () => request<{ token: string }>("/api/widget/token", { method: "POST" });

/** 위젯 토큰을 버린다. 그 토큰으로 인증해서 로그아웃한 뒤에도 부를 수 있다 */
export const revokeWidgetToken = (token: string) =>
  send("/api/widget/token", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).then(res => parse<void>(res));

/** 두 사람 중 누구나 사귄 날을 고친다 */
export const updateStartedOn = (startedOn: string) =>
  request<void>("/api/couple/started-on", { method: "PUT", body: JSON.stringify({ startedOn }) });

/** 나와 상대 중 누구의 생일이든 고친다. birthday를 빈 문자열로 보내면 지운다 */
export const updateBirthday = (userId: string, birthday: string) =>
  request<void>("/api/couple/birthday", { method: "PUT", body: JSON.stringify({ userId, birthday }) });

/** 탈퇴 신청을 되돌린다 */
export const restoreAccount = () => request<IUser>("/api/me/restore", { method: "POST" });

/** 탈퇴 신청. 바로 지우지 않고 30일 뒤에 지워지며, 이 기기는 로그아웃한다 */
export const deleteAccount = async () => {
  await request<void>("/api/me", { method: "DELETE" });
  saveSession(undefined);
};

export const getMe = () => request<IMe>("/api/me");

/** 상대를 count번 콕 찌른다. delivered가 false면 상대 기기에 알림이 가지 않았다 */
export const pokePartner = (count: number, keepalive = false) =>
  request<{ delivered: boolean }>("/api/couple/poke", { method: "POST", body: JSON.stringify({ count }), keepalive });

/** 상대가 마지막으로 나를 찌른 때와 그때 찌른 횟수. 찌른 적이 없으면 receivedAt이 null */
export const getReceivedPoke = () => request<{ receivedAt: string | null; count: number }>("/api/couple/poke");

/** near를 주면 가게 이름 검색을 그 자리에서 가까운 순으로 한다. 서버는 이 위치를 남기지 않는다 */
export const searchPlaces = (q: string, near?: ILatLng) =>
  request<{ places: IPlace[] }>(
    `/api/location/search?${new URLSearchParams({ q, ...(near && { lat: near.lat.toFixed(4), lng: near.lng.toFixed(4) }) })}`,
  ).then(({ places }) => places);

export const setMyLocation = (place: IPlace) => request<ILocation>("/api/me/location", { method: "PUT", body: JSON.stringify(place) });

export const clearMyLocation = () => request<void>("/api/me/location", { method: "DELETE" });

/** 받지 않을 알림 종류를 통째로 바꾼다 */
export const setPushMuted = (muted: TPushKind[]) =>
  request<{ muted: TPushKind[] }>("/api/me/push-muted", { method: "PUT", body: JSON.stringify({ muted }) });

/** 살금살금 모드를 켜거나 끈다 */
export const setQuietMode = (on: boolean) => request<{ on: boolean }>("/api/me/quiet-mode", { method: "PUT", body: JSON.stringify({ on }) });

export const registerDeviceToken = (token: string, environment: string) =>
  request<void>("/api/me/device-token", { method: "PUT", body: JSON.stringify({ token, environment }) });

export const unregisterDeviceToken = (token: string) =>
  request<void>("/api/me/device-token", { method: "DELETE", body: JSON.stringify({ token }) });

/** 보낸 필드만 바꾼다. color를 빈 문자열로 보내면 기본 색으로 돌아간다 */
export const updateMe = (patch: { nickname?: string; color?: string }) =>
  request<IUser>("/api/me", { method: "PATCH", body: JSON.stringify(patch) });

export const uploadAvatar = (image: Blob) =>
  request<IUser>("/api/me/avatar", { method: "PUT", body: image, headers: { "Content-Type": image.type || "application/octet-stream" } });

export const deleteAvatar = () => request<IUser>("/api/me/avatar", { method: "DELETE" });

export const getCalendar = (month: string) =>
  request<{ days: ICalendarDay[] }>(`/api/calendar?month=${month}`).then(({ days }) => days);

export const getDay = (day: string) => request<IDay>(`/api/days/${day}`);

export interface IPersonStats {
  entries: number;
  comments: number;
  /** comments 가운데 음성 댓글 수 */
  voices: number;
  photos: number;
  /** 끄적끄적 본문 글자 수를 모두 더한 값 */
  chars: number;
  /** 내 글에 상대가 누른 좋아요 수 */
  likesReceived: number;
  questions: number;
  schedules: number;
  /** 지금 상대를 콕 찌른 횟수 */
  pokes: number;
  /** 처음 끄적끄적을 쓴 날(YYYY-MM-DD). 아직 없으면 null */
  firstDay: string | null;
}

export interface IStats {
  mine: IPersonStats;
  partner: IPersonStats;
  /** 두 사람 모두 끄적끄적을 쓴 날 수 */
  bothDays: number;
}

export interface IGalleryPhoto extends IPhoto {
  /** 사진이 붙은 끄적끄적의 날짜 */
  day: string;
  authorId: string;
}

export const getStats = () => request<IStats>("/api/stats");

export interface IGalleryVoice {
  id: string;
  /** 녹음한 사람 */
  authorId: string;
  /** 댓글이 달린 끄적끄적의 주인과 날짜 */
  entryAuthorId: string;
  day: string;
  createdAt: string;
  voice: { url: string; durationMs: number; wave?: string };
}

/** 모아보기에서 누구 것만 볼지. 없으면 둘 다 본다 */
export type TStatsWho = "mine" | "partner";

const statsListQuery = (offset: number, who: TStatsWho | undefined) => new URLSearchParams({ offset: String(offset), ...(who && { who }) });

/** 끄적끄적 날짜가 최근인 음성 댓글부터 준다. who는 녹음한 사람으로 거른다. 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsVoices = (offset: number, who?: TStatsWho) =>
  request<{ voices: IGalleryVoice[]; nextOffset: number | null }>(`/api/stats/voices?${statsListQuery(offset, who)}`);

/** 끄적끄적 날짜가 최근인 사진부터 준다. who는 올린 사람으로 거른다. 다음 쪽이 없으면 nextOffset이 null이다 */
export const getStatsPhotos = (offset: number, who?: TStatsWho) =>
  request<{ photos: IGalleryPhoto[]; nextOffset: number | null }>(`/api/stats/photos?${statsListQuery(offset, who)}`);

/**
 * 새로 쓰면 create와 화면이 아는 오늘을, 고치면 읽어 둔 글의 updatedAt을 준다.
 * 그 사이 다른 기기에서 쓰거나 고쳤으면 서버가 409로 막아서 모르고 덮어쓰지 않는다.
 * 화면을 켜 둔 채 자정이 지나 clientToday가 서버의 오늘과 다르면 412로 막는다
 */
/** 글과 함께 바꿀 사진. 고치면서 뺀 사진과, 미리 올려 둔 사진 가운데 글에 붙일 사진이다 */
export interface IEntryPhotoChange {
  removePhotoIds: string[];
  draftPhotoIds: string[];
}

export const saveEntry = (
  day: string,
  text: IRichText,
  base: { create: true; clientToday: string } | { baseUpdatedAt: string },
  photos: IEntryPhotoChange,
) => request<IEntry>(`/api/days/${day}`, { method: "PUT", body: JSON.stringify({ ...text, ...base, ...photos }) });

/** 쓴 날에만 지울 수 있다. 댓글과 사진도 같이 지워진다 */
export const deleteEntry = (day: string) => request<void>(`/api/days/${day}`, { method: "DELETE" });

export const saveEntryDraft = (day: string, text: IRichText) =>
  request<IEntryDraft>(`/api/days/${day}/draft`, { method: "PUT", body: JSON.stringify(text) });

export const deleteEntryDraft = (day: string) => request<void>(`/api/days/${day}/draft`, { method: "DELETE" });

/** 글을 남기기 전에 사진을 미리 올려 둔다. 원본을 그대로 보내면 서버가 줄여서 저장한다. 글을 남길 때 saveEntry에 id를 보내야 글에 붙는다 */
export const uploadDraftPhoto = (day: string, file: File) =>
  request<IPhoto>(`/api/days/${day}/draft/photos`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deleteDraftPhoto = (day: string, photoId: string) => request<void>(`/api/days/${day}/draft/photos/${photoId}`, { method: "DELETE" });

/** 연타를 모아 보낸다. 화면을 떠나는 중에도 요청이 끝나게 keepalive를 켤 수 있다 */
export const addLikes = (entryId: string, count: number, keepalive = false) =>
  request<{ likes: number; myLikes: number }>(`/api/entries/${entryId}/likes`, { method: "POST", body: JSON.stringify({ count }), keepalive });

export const addComment = (entryId: string, body: string) =>
  request<IComment>(`/api/entries/${entryId}/comments`, { method: "POST", body: JSON.stringify({ body }) });

export const addVoiceComment = (entryId: string, blob: Blob, durationMs: number, wave?: string) =>
  request<IComment>(`/api/entries/${entryId}/comments/voice?${new URLSearchParams({ ms: String(Math.round(durationMs)), ...(wave && { wave }) })}`, {
    method: "POST",
    body: blob,
    headers: { "Content-Type": blob.type || "application/octet-stream" },
  });

/** 내 댓글만 고칠 수 있다 */
export const updateComment = (id: string, body: string) =>
  request<IComment>(`/api/comments/${id}`, { method: "PUT", body: JSON.stringify({ body }) });

/** 내 댓글만 지울 수 있다 */
export const deleteComment = (id: string) => request<void>(`/api/comments/${id}`, { method: "DELETE" });

export const setCommentLike = (id: string, liked: boolean, keepalive = false) =>
  request<{ liked: boolean }>(`/api/comments/${id}/like`, { method: liked ? "PUT" : "DELETE", keepalive });

export type TRepeatUnit = "day" | "week" | "month" | "year";

/** 일정의 반복 규칙. 회차를 따로 고치거나 지울 수는 없어서, 고치고 지우면 모든 회차가 함께 바뀐다 */
export interface IScheduleRepeat {
  unit: TRepeatUnit;
  /** 매주일 때 반복하는 요일. 0이 일요일이고 첫 회차의 요일은 늘 들어 있다. 다른 주기에서는 비어 있다 */
  weekdays: number[];
  /** 이날까지 시작하는 회차만 있다(YYYY-MM-DD). null이면 끝없이 반복한다 */
  until: string | null;
}

export interface IScheduleInput {
  title: string;
  startsOn: string;
  /** 비우면 시작일과 같은 날 */
  endsOn: string;
  /** HH:MM. 둘 다 비우면 종일 일정이다 */
  startTime: string;
  endTime: string;
  location: string;
  memo: string;
  /** 둘이 만나는 일정처럼 두 사람 모두의 일정이면 true. 아니면 등록한 사람의 일정이다 */
  together: boolean;
  /**
   * 시작보다 몇 분 먼저 일정 주인에게 알릴지. null이면 알리지 않는다.
   * 종일 일정은 그날 0시 기준이라 0 이하로 그날 안의 시각을 뜻한다(-540은 오전 9시)
   */
  remindMinutes: number | null;
  /** null이면 한 번뿐인 일정이다. 반복하면 startsOn과 endsOn이 첫 회차의 날짜다 */
  repeat: IScheduleRepeat | null;
}

export interface ISchedule {
  id: string;
  authorId: string;
  title: string;
  startsOn: string;
  endsOn: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  memo: string;
  together: boolean;
  remindMinutes: number | null;
  /**
   * 반복하는 일정이면 목록에 회차마다 한 건씩 같은 id로 오고, startsOn과 endsOn은 그 회차의 날짜다.
   * 첫 회차의 날짜는 repeat.startsOn, repeat.endsOn에 있다. 예전 서버는 보내지 않는다
   */
  repeat?: (IScheduleRepeat & { startsOn: string; endsOn: string }) | null;
  createdAt: string;
  updatedAt: string;
}

/** 사귄 날에서 계산한 100일 단위 기념일과 n주년, 등록한 생일 */
export interface IAnniversary {
  day: string;
  title: string;
  key: string;
}

/** 공휴일이나 어드민이 고른 기념일, 잡절. 캘린더 화면에만 보이고 ics 내려받기와 구독에는 들어가지 않는다. 하루에 둘이 겹치면 두 건으로 온다 */
export interface IHoliday {
  day: string;
  name: string;
}

/** from과 to 사이에 걸친 일정과 기념일. 둘 다 포함한다. holidays와 specialDays는 예전 서버가 보내지 않는다 */
export const listSchedules = (from: string, to: string) =>
  request<{ schedules: ISchedule[]; anniversaries: IAnniversary[]; gifts?: IGift[]; holidays?: IHoliday[]; specialDays?: IHoliday[] }>(
    `/api/schedules?from=${from}&to=${to}`,
  );

export const createSchedule = (input: IScheduleInput) => request<ISchedule>("/api/schedules", { method: "POST", body: JSON.stringify(input) });

/** baseUpdatedAt은 고치기 시작할 때의 값이다. 그 사이 상대가 고쳤으면 서버가 409로 막는다 */
export const updateSchedule = (id: string, input: IScheduleInput, baseUpdatedAt?: string) =>
  request<ISchedule>(`/api/schedules/${id}`, { method: "PUT", body: JSON.stringify({ ...input, baseUpdatedAt }) });

export const deleteSchedule = (id: string) => request<void>(`/api/schedules/${id}`, { method: "DELETE" });

/** 몇 분만 열리는 ics 내려받기 주소. scheduleId를 빼면 일정 전체와 기념일이다 */
export const getScheduleDownloadLink = (scheduleId?: string) =>
  request<{ url: string }>("/api/schedules/download-link", { method: "POST", body: JSON.stringify({ scheduleId: scheduleId ?? "" }) });

/** 캘린더 앱 구독 주소. 만들지 않았으면 null */
export const getCalendarFeed = () => request<{ url: string | null }>("/api/schedules/feed");

/** 새로 만들면 앞의 주소는 막힌다 */
export const renewCalendarFeed = () => request<{ url: string }>("/api/schedules/feed", { method: "POST" });

export const deleteCalendarFeed = () => request<{ url: null }>("/api/schedules/feed", { method: "DELETE" });

export type TQuestionKind = "choice" | "text";
export type TQuestionMode = "each" | "together";

export interface IQuestionSummary {
  id: string;
  title: string;
  kind: TQuestionKind;
  mode: TQuestionMode;
  authorId: string;
  createdAt: string;
  mineAnswered: boolean;
  partnerAnswered: boolean;
  /** 상대가 나를 찔렀고 내가 아직 답하지 않았을 때만 있다 */
  pokedAt: string | null;
  messageCount: number;
  /** 고정한 질문은 목록 맨 위에 온다 */
  pinnedAt: string | null;
  /** 보관한 질문은 보관함에만 나온다. 보관하면 고정은 풀린다 */
  archivedAt: string | null;
}

export interface IQuestionAnswer {
  optionId: string | null;
  body: string | null;
  updatedAt: string;
}

export interface IQuestion extends IQuestionSummary {
  options: { id: string; label: string; authorId: string }[];
  mine: IQuestionAnswer | null;
  /** 각자 답하기에서 공개 전이면 null */
  partner: IQuestionAnswer | null;
  revealed: boolean;
  canChange: boolean;
  myPokeAt: string | null;
  messages: { id: string; authorId: string; body: string; createdAt: string }[];
}

export const listQuestions = (q: string, archived = false) =>
  request<{ questions: IQuestionSummary[] }>(`/api/questions?q=${encodeURIComponent(q)}&archived=${archived}`).then(({ questions }) => questions);

export const createQuestion = (input: { title: string; kind: TQuestionKind; mode: TQuestionMode; options: string[] }) =>
  request<IQuestion>("/api/questions", { method: "POST", body: JSON.stringify(input) });

export const getQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}`);

export const answerQuestion = (id: string, answer: { optionId?: string; body?: string }) =>
  request<IQuestion>(`/api/questions/${id}/answer`, { method: "PUT", body: JSON.stringify(answer) });

export const addQuestionOption = (id: string, label: string) =>
  request<IQuestion>(`/api/questions/${id}/options`, { method: "POST", body: JSON.stringify({ label }) });

export const addQuestionMessage = (id: string, body: string) =>
  request<IQuestion>(`/api/questions/${id}/messages`, { method: "POST", body: JSON.stringify({ body }) });

export const pokeQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}/poke`, { method: "POST" });

/** 두 사람이 같은 목록을 보니 고정과 보관도 같이 보인다 */
export const pinQuestion = (id: string, pinned: boolean) =>
  request<IQuestion>(`/api/questions/${id}/pinned`, { method: "PUT", body: JSON.stringify({ pinned }) });

export const archiveQuestion = (id: string, archived: boolean) =>
  request<IQuestion>(`/api/questions/${id}/archived`, { method: "PUT", body: JSON.stringify({ archived }) });

export type TInviteStatus = "valid" | "expired" | "used";

/** 로그인 없이 여는 초대 조회의 초대한 사람. 공개 응답이라 id 같은 정보는 빠져 있다 */
export interface IInviter {
  nickname: string;
  avatarUrl: string | null;
  color: string | null;
}

/** 쓸 수 없는 초대는 status만 온다 */
export type TPublicInvite =
  | { status: "valid"; code: string; inviter: IInviter; expiresAt: string; startedOn?: string; mine?: boolean }
  | { status: Exclude<TInviteStatus, "valid"> };

export interface IInvite {
  code: string;
  inviter: IUser;
  expiresAt: string;
  status: TInviteStatus;
  /** 초대한 사람이 고른 사귄 날. 예전 초대는 없다 */
  startedOn?: string;
}

/** 전에 만든 쓰지 않은 초대는 서버가 지운다 */
export const createInvite = (startedOn: string) =>
  request<IInvite>("/api/invites", { method: "POST", body: JSON.stringify({ startedOn }) });

/** 내가 만든 초대 중 아직 쓸 수 있는 것. 없으면 null */
export const getMyInvite = () => request<{ invite: IInvite | null }>("/api/invites/mine").then(({ invite }) => invite);

/** 로그인 없이도 부른다. 로그인했으면 서버가 내가 만든 초대인지(mine) 알려 준다 */
export const getInvite = (code: string) => request<TPublicInvite>(`/api/invites/${encodeURIComponent(code)}`);

export const acceptInvite = (code: string) =>
  request<void>(`/api/invites/${encodeURIComponent(code)}/accept`, { method: "POST" });

export interface IAdminSummary {
  users: number;
  couples: number;
  signedUpWeek: number;
  activeWeek: number;
  activeToday: number;
  leaving: number;
  /** 닉네임까지 정하고 상대를 기다리는 사람 */
  waitingPartner: number;
  /** 최근 30일 동안 지운 계정 수 */
  deletedMonth: number;
}

export type TAdminProvider = "apple" | "kakao" | "email" | "dev";

export interface IAdminUser {
  id: string;
  nickname: string;
  email: string | null;
  providers: TAdminProvider[];
  createdAt: string;
  /** 마지막으로 로그인하거나 토큰을 새로 받은 때 */
  lastActive: string | null;
  coupleId: string | null;
  startedOn: string | null;
  partner: string | null;
  /** 탈퇴를 신청한 때. 신청하지 않았으면 null */
  leavingRequestedAt: string | null;
  /** 탈퇴를 신청했으면 계정이 지워질 날(YYYY-MM-DD) */
  leavingOn: string | null;
  /** 상대와 연결되지 않았으면 null */
  passes: { granted: number; used: number; left: number } | null;
  /** 관리자가 더 준(음수면 거둔) 이용권의 합 */
  extraPasses: number;
  /** 지금 남은 실타래. 예전 서버는 보내지 않는다 */
  points?: number;
  activity: { entries: number; photos: number; comments: number; questions: number; schedules: number };
}

export interface IAdminPassGrant {
  id: string;
  nickname: string;
  amount: number;
  reason: string;
  grantedBy: string | null;
  createdAt: string;
}

export const getAdminSummary = () => request<IAdminSummary>("/api/admin/summary");

export const getAdminUsers = () => request<IAdminUser[]>("/api/admin/users");

export const getAdminPassGrants = () => request<IAdminPassGrant[]>("/api/admin/pass-grants");

/** 한 사람에게 실타래를 amount개 준다. 음수면 거두고, 남은 것보다 많이 거두지는 못한다 */
export const grantUserPoints = (userId: string, amount: number, reason: string) =>
  request<{ points: number }>(`/api/admin/users/${userId}/points`, { method: "POST", body: JSON.stringify({ amount, reason }) });

/** 커플의 두 사람에게 각각 amount장을 준다. 음수면 거둔다 */
export const grantCouplePasses = (coupleId: string, amount: number, reason: string) =>
  request<{ granted: number }>(`/api/admin/couples/${coupleId}/passes`, { method: "POST", body: JSON.stringify({ amount, reason }) });

export interface IPatchNote {
  /** YYYY-MM-DD */
  day: string;
  items: string[];
}

/** 새것이 앞에 온다. 로그인 없이 읽는다 */
export const getPatchNotes = () => request<IPatchNote[]>("/api/patch-notes");

export interface IAdminTrendDay {
  day: string;
  signUps: number;
  active: number;
  deleted: number;
}

export interface IAdminStatus {
  dbBytes: number;
  photoBytes: number;
  voiceBytes: number;
  diskFree: number;
  diskTotal: number;
  /** 서버를 켠 뒤 보낸 알림. gone은 앱을 지운 기기라서 토큰을 지운 수다 */
  push: { sent: number; gone: number; failed: number; lastError: string; lastErrorAt: string | null };
  /** 지금 열려 있는 화면 수와 그 화면을 연 커플 수. 이 요청을 보낸 화면은 서버가 빼고 센다. 예전 서버는 보내지 않는다 */
  live?: { streams: number; couples: number };
  startedAt: string;
}

export type TAdminActionKind = "passes" | "points" | "withdraw" | "restore" | "purge" | "sign-out" | "unlink" | "patch-note-save" | "patch-note-delete" | "special-day-save" | "special-day-delete";

export interface IAdminAction {
  id: string;
  action: TAdminActionKind;
  admin: string | null;
  targetId: string;
  /** 대상 계정의 닉네임. 지워졌으면 null */
  target: string | null;
  detail: string;
  createdAt: string;
}

export const getAdminTrends = () => request<IAdminTrendDay[]>("/api/admin/trends");

export const getAdminStatus = () => request<IAdminStatus>("/api/admin/status");

export const getAdminActions = () => request<IAdminAction[]>("/api/admin/actions");

/** 본인이 탈퇴를 신청한 것과 같다. 유예 기간 동안은 adminRestoreUser로 되돌릴 수 있다 */
export const adminWithdrawUser = (id: string) => request<void>(`/api/admin/users/${id}/withdraw`, { method: "POST" });

export const adminRestoreUser = (id: string) => request<void>(`/api/admin/users/${id}/restore`, { method: "POST" });

/** 탈퇴를 신청한 계정만 지울 수 있다 */
export const adminPurgeUser = (id: string) => request<void>(`/api/admin/users/${id}/purge`, { method: "POST" });

export const adminSignOutUser = (id: string) => request<void>(`/api/admin/users/${id}/sign-out`, { method: "POST" });

/** 연결을 끊고 두 사람이 함께 쌓은 기록을 모두 지운다 */
export const adminUnlinkCouple = (coupleId: string) => request<void>(`/api/admin/couples/${coupleId}/unlink`, { method: "POST" });

export const adminSavePatchNote = (day: string, items: string[]) =>
  request<IPatchNote>(`/api/admin/patch-notes/${day}`, { method: "PUT", body: JSON.stringify({ items }) });

export const adminDeletePatchNote = (day: string) => request<void>(`/api/admin/patch-notes/${day}`, { method: "DELETE" });

/** 모든 커플의 캘린더에 보이는 기념일과 잡절. 날짜가 매년 같으면 month와 day를, 음력처럼 해마다 바뀌면 천문연 이름(sourceName)을 쓴다 */
export interface IAdminSpecialDay {
  id: string;
  name: string;
  month: number | null;
  day: number | null;
  sourceName: string | null;
  enabled: boolean;
  /** 오늘부터 가장 가까운 날. 천문연에서 아직 받지 못했으면 null */
  next: string | null;
}

export type TSpecialDayInput = Pick<IAdminSpecialDay, "name" | "month" | "day" | "sourceName"> & { enabled?: boolean };

/** sourceNames는 천문연에서 받아 둔 기념일과 잡절 이름이다 */
export const getAdminSpecialDays = () => request<{ days: IAdminSpecialDay[]; sourceNames: string[] }>("/api/admin/special-days");

export const adminCreateSpecialDay = (input: TSpecialDayInput) =>
  request<IAdminSpecialDay>("/api/admin/special-days", { method: "POST", body: JSON.stringify(input) });

export const adminUpdateSpecialDay = (id: string, input: TSpecialDayInput) =>
  request<IAdminSpecialDay>(`/api/admin/special-days/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const adminDeleteSpecialDay = (id: string) => request<void>(`/api/admin/special-days/${id}`, { method: "DELETE" });

/** 선물 상점의 한 가지. 가격은 서버가 정한다 */
export interface IGiftItem {
  kind: TGiftKind;
  name: string;
  /** 실타래 수 */
  price: number;
  /** 상점에서 묶어 보여 주는 갈래 이름. 예전 서버는 보내지 않는다 */
  group?: string;
  /** 받은 사람이 쓸 수 없고 선물함에 간직만 하는 선물 */
  keepsake?: boolean;
  /** 받은 사람이 쓰면 쌓이는 애정 경험치. 간직만 하는 선물은 0 */
  xp?: number;
}

/** 웹 그림 파일(assets/gifts/<kind>.svg)과 맞춘다 */
export type TGiftKind =
  | "candy"
  | "lollipop"
  | "cookie"
  | "gummy-bear"
  | "chocolate-bar"
  | "donut"
  | "macaron"
  | "heart-chocolate"
  | "pepero"
  | "cotton-candy"
  | "pudding"
  | "ice-cream"
  | "cupcake"
  | "cake-slice"
  | "strawberry"
  | "cherry"
  | "watermelon"
  | "onigiri"
  | "taiyaki"
  | "coffee"
  | "bubble-tea"
  | "pizza"
  | "burger"
  | "cherry-blossom"
  | "sunflower"
  | "heart-balloon"
  | "love-letter"
  | "gift-box"
  | "clover"
  | "snowman"
  | "mitten"
  | "christmas-tree"
  | "candle"
  | "perfume"
  | "music-box"
  | "ring"
  | "rainbow"
  | "moon"
  | "star";

export interface IGift {
  id: string;
  kind: TGiftKind;
  /** 상점의 이름. 상점에서 뺀 선물이면 "선물" */
  name: string;
  /** 내가 보냈으면 true, 받았으면 false */
  fromMe: boolean;
  createdAt: string;
  /** 주고받은 날(YYYY-MM-DD, 한국 날짜) */
  day: string;
  /** 받은 사람이 열어 본 때. 아직이면 null */
  seenAt: string | null;
  /** 받은 사람이 썼는지. 예전에 실타래로 바꾼 선물도 쓴 것으로 온다. 보낸 사람에게는 늘 false로 온다 */
  used?: boolean;
  /** 받은 사람이 지금 쓰면 쌓이는 애정 경험치. 쓸 수 없으면 0 */
  useXp?: number;
  /** 쓸 수 없고 간직만 하는 선물인지 */
  keepsake?: boolean;
}

export interface IGifts {
  /** 지금 쓸 수 있는 실타래(재화 이름이 실타래이고 API는 points라고 부른다) */
  points: number;
  pointsPerEntry: number;
  /** 기념일에 남긴 글로 받는 실타래 */
  pointsPerFever: number;
  /** 지난 날짜 쓰기 이용권 한 장 값(실타래). 예전 서버는 보내지 않는다 */
  passPrice?: number;
  /** 오늘이 기념일이면 그 이름(예: 300일, 1주년, 도윤 생일) */
  feverToday: string | null;
  catalog: IGiftItem[];
  /** 두 사람이 주고받은 선물. 최근 것이 앞에 온다 */
  gifts: IGift[];
  /** 연인 키우기 캐릭터의 파츠 조합(그리기 전에 sanitizeCharacter로 거른다). 고르지 않았으면 null이고, 예전 서버는 보내지 않는다 */
  characters?: { mine: unknown; partner: unknown };
}

export const listGifts = () => request<IGifts>("/api/gifts");

/** 실타래로 선물을 사서 상대에게 보낸다. 실타래가 모자라면 409 */
export const sendGift = (kind: TGiftKind) =>
  request<{ points: number; gift: IGift; delivered: boolean }>("/api/gifts", { method: "POST", body: JSON.stringify({ kind }) });

/** 상대의 캐릭터를 바꾼다. 내 캐릭터는 상대가 꾸며 준다 */
export const putPartnerCharacter = (character: unknown) =>
  request<{ character: unknown }>("/api/couple/partner-character", { method: "PUT", body: JSON.stringify({ character }) });

export type TPetAction = "feed" | "snack" | "sleep" | "walk" | "hug" | "pat" | "sing" | "love";

export interface IPetState {
  /** 배부름, 기운, 기분. 0~100이다. 10 이하면 배고픔, 수면부족, 삐짐 상태이고 셋 다 0이면 뒤돌아 앉는다 */
  stats: { fullness: number; energy: number; happiness: number };
  /** 돌보기마다 다시 할 수 있을 때까지 남은 초. 지금 할 수 있으면 0 */
  waitSeconds: Record<TPetAction, number>;
  /** 행동마다 지금까지 한 횟수와 마지막 시각. 한 번도 안 한 행동은 없다. 예전 서버는 보내지 않는다 */
  history?: IPetHistory[];
  /** 상대 캐릭터의 애정 레벨과 보상. 예전 서버는 보내지 않는다 */
  affection?: IPetAffection;
}

/** 애정 레벨. 게이지를 실제로 채운 양이 경험치(xp)로 쌓인다 */
export interface IPetAffection {
  level: number;
  /** 누적 경험치 */
  xp: number;
  /** 지금 레벨이 시작된 누적 경험치 */
  levelXp: number;
  /** 다음 레벨이 되는 누적 경험치 */
  nextXp: number;
  /** 오늘이 기념일이나 생일이면 그 이름(예: 100일). 이날은 경험치가 두 배로 쌓인다 */
  fever?: string;
  /** 2레벨부터 40레벨까지의 실타래 보상이고, 레벨이 35를 넘으면 지금 레벨보다 5레벨 앞까지 늘어난다. 돌보는 사람에게만 온다. bonus면 5의 배수 레벨이라 3배다 */
  rewards?: { level: number; points: number; claimed: boolean; bonus?: boolean }[];
}

export interface IPetHistory {
  action: TPetAction;
  count: number;
  lastAt: string;
}

export type TPetGender = "male" | "female";

/** 캐릭터 주인이 고른 지금 기분. 키는 서버 petMoods와 같다 */
export type TPetMood = "calm" | "happy" | "flutter" | "excited" | "cheer" | "anxious" | "sad" | "gloomy" | "sick" | "tired" | "angry" | "rage" | "miss" | "wistful" | "sob" | "busy";

/** 고른 기분과 고른 때. 서버는 고른 지 4시간이 지나면 보내지 않는다 */
export interface IPetMood {
  mood: TPetMood;
  at: string;
}

export interface IPet extends IPetState {
  /** 상대 캐릭터의 파츠 조합. 고르지 않았으면 null */
  character: unknown;
  /** 상대 캐릭터의 성별. null이면 아직 고르지 않아서 고르는 화면부터 보여 준다. 예전 서버는 보내지 않는다 */
  gender?: TPetGender | null;
  /** 성별 교환권 값(실타래) */
  genderSwapPrice?: number;
  /** 상대 캐릭터의 이름. 짓지 않았으면 null이고 예전 서버는 보내지 않는다 */
  name?: string | null;
  /** 지금 이름을 바꾸는 값(실타래). 처음 한 번은 0이다 */
  renamePrice?: number;
  /** 의상 상점. id는 "칸:파츠"(예: top:hoodie)다. 예전 서버는 보내지 않는다 */
  shop?: { id: string; price: number }[];
  /** 사지 않아도 입힐 수 있는 기본 옷 id */
  free?: string[];
  /** 상대 캐릭터의 옷장에 있는 옷 id */
  owned?: string[];
  /** 옷을 살 내 실타래 */
  points?: number;
  /** 개발 서버면 true. 남은 시간이 있어도 돌보기를 막지 않는다 */
  devMode?: boolean;
  /** 상대 캐릭터의 방(벽지, 바닥, 커튼, 가구). 꾸미지 않았으면 null. 그리기 전에 sanitizeHome으로 거른다 */
  home?: unknown;
  /** 상대가 고른 지금 기분. 고르지 않았으면 null이고 예전 서버는 보내지 않는다 */
  mood?: IPetMood | null;
  /** 상대가 돌보는 내 캐릭터와 방. 나는 상태와 내 기분만 본다. 예전 서버는 보내지 않는다 */
  mine?: { character: unknown; home?: unknown; gender?: TPetGender | null; name?: string | null; stats: IPetState["stats"]; history?: IPetHistory[]; mood?: IPetMood | null; affection?: IPetAffection; owned?: string[] };
}

/** 상대 캐릭터의 모습과 게이지 */
export const getPet = () => request<IPet>("/api/pet");

/** 상대 캐릭터의 방을 꾸민다. 가구는 상대 옷장에 있는 것만 놓을 수 있다 */
export const putPartnerHome = (home: unknown) =>
  request<{ home: unknown }>("/api/couple/partner-home", { method: "PUT", body: JSON.stringify({ home }) });

/** 상대 캐릭터에게 입힐 옷을 산다. 값은 내 실타래에서 빠진다 */
/** gift면 상대에게 선물 팝업과 푸시가 간다. 사고 입히는 것은 같다 */
export const buyCharacterItem = (id: string, gift = false) =>
  request<{ points: number; owned: string[] }>("/api/pet/items", { method: "POST", body: JSON.stringify({ id, gift }) });

/** 상대 캐릭터를 돌본다. count는 기다림 없는 돌보기(안아주기, 쓰다듬기, 사랑해)를 연타한 수이고 서버가 30까지 센다. 아직 할 수 없으면 409와 함께 이유가 온다 */
export const carePet = (action: TPetAction, count = 1) =>
  request<IPetState>("/api/pet/care", { method: "POST", body: JSON.stringify({ action, count }) });

/** 상대 캐릭터의 성별을 처음 한 번 고른다. 꾸민 적이 없으면 그 성별의 기본 모습을 입혀서 돌려준다 */
export const pickPetGender = (gender: TPetGender) =>
  request<{ gender: TPetGender; character: unknown }>("/api/pet/gender", { method: "POST", body: JSON.stringify({ gender }) });

/** 성별 교환권을 사서 상대 캐릭터의 성별을 바꾼다. 새 성별의 기본 모습으로 갈아입고, 값은 내 실타래에서 빠진다 */
export const swapPetGender = () =>
  request<{ gender: TPetGender; character: unknown; points: number }>("/api/pet/gender/swap", { method: "POST" });

/** 이름 변경권을 사서 상대 캐릭터의 이름을 바꾼다. 처음 한 번은 무료이고, renamePrice는 다음에 바꿀 값이다 */
export const renamePet = (name: string) =>
  request<{ name: string; points: number; renamePrice: number }>("/api/pet/name", { method: "POST", body: JSON.stringify({ name }) });

/** 내 지금 기분을 고른다. null이면 지운다. 기분이 바뀌면 상대에게 알림이 간다 */
export const setPetMood = (mood: TPetMood | null) =>
  request<{ mood: IPetMood | null }>("/api/pet/mood", { method: "POST", body: JSON.stringify({ mood: mood ?? "" }) });

/** 애정 레벨 보상을 받는다. level을 빼면 받을 수 있는 것을 모두 받는다. 받을 게 없으면 409가 온다 */
export const claimPetLevelReward = (level = 0) =>
  request<{ affection: IPetAffection; points: number; claimed: number }>("/api/pet/level-rewards", { method: "POST", body: JSON.stringify({ level }) });

/** 개발 서버에서만 된다. 상대나 내 캐릭터의 게이지 하나를 0으로 내린다 */
export const drainPetGauge = (whose: "partner" | "mine", gauge: keyof IPetState["stats"]) =>
  request<void>("/api/pet/dev/drain", { method: "POST", body: JSON.stringify({ whose, gauge }) });

/** 받은 선물을 써서 내가 키우는 상대 캐릭터에 애정 경험치를 쌓는다. 보낸 사람에게는 알리지 않는다 */
export const applyGift = (id: string) => request<{ xp: number; affection: IPetAffection }>(`/api/gifts/${id}/use`, { method: "POST" });

/** 실타래로 지난 날짜 쓰기 이용권을 count장 산다 */
export const buyPasses = (count: number) =>
  request<{ points: number; passes: { granted: number; used: number; left: number } }>("/api/passes/buy", {
    method: "POST",
    body: JSON.stringify({ count }),
  });

/** 지금 상대에게 받은 선물 가운데 실타래로 바꾸지 않은 것 모두. 최근 것이 앞에 온다 */
export const getReceivedGifts = () => request<{ gifts: IGift[] }>("/api/gifts/received");

/** 관리자가 준 실타래 한 번. 받은 사람에게 팝업으로 알린다 */
export interface IPointGrant {
  id: string;
  amount: number;
  /** 관리자가 적은 사유 */
  note: string;
  createdAt: string;
}

/** 받았지만 아직 열어 보지 않은 선물과 관리자가 준 실타래. 먼저 받은 것이 앞에 온다. 예전 서버는 grants를 보내지 않는다 */
/** 상점에서 선물하기로 받은 연인 키우기 옷이나 가구 하나 */
export interface IPetItemGift {
  id: string;
  /** 상품 id(예: hat:catears) */
  item: string;
  createdAt: string;
}

export const getUnseenGifts = () => request<{ gifts: IGift[]; grants?: IPointGrant[]; petGifts?: IPetItemGift[] }>("/api/gifts/unseen");

/** eat은 먹기, go는 가기, do는 하기. 이름은 server/bucket.go와 같다 */
export type TBucketCategory = "eat" | "go" | "do";

/** 먹도감 음식이나 깃발과 이은 버킷리스트. 체크는 버킷리스트가 따로 들고 있다 */
export interface IBucketLink {
  id: string;
  title: string;
}

/** 버킷리스트의 가기에 붙인 위치. 지도의 깃발 하나와 이어져 있어서 label은 그 깃발의 이름이다 */
export interface IBucketPlace extends IPlace {
  flagId: string;
}

export interface IBucketItem {
  id: string;
  authorId: string;
  title: string;
  /** 하나도 안 골랐으면 빈 배열이다 */
  categories: TBucketCategory[];
  createdAt: string;
  /** 다 했다고 체크한 때와 사람. 아직이면 null */
  doneAt: string | null;
  doneBy: string | null;
  /** 이은 먹도감 음식. 먹은 날은 먹도감이 따로 들고 있어서 체크와 같이 움직이지 않는다. 예전 서버는 보내지 않는다 */
  food?: { id: string; name: string } | null;
  /** 가기에 붙인 위치. 예전 서버는 보내지 않는다 */
  place?: IBucketPlace | null;
}

/** 아직 안 한 것이 최근에 넣은 것부터, 다 한 것이 최근에 한 것부터 그 뒤에 온다 */
export const listBucket = () => request<{ items: IBucketItem[] }>("/api/bucket");

/**
 * foodName을 같이 보내면 먹도감에도 아직 안 먹은 음식으로 담고 그 음식과 잇는다.
 * 그때 foodAdded가 오고, 먹도감에 이미 있는 음식이면 false다. 그 음식이 다른 버킷리스트와 이어져 있으면 food가 비어 온다.
 * place를 같이 보내면 그 자리에 깃발을 꽂고 잇는다. 깃발이 꽉 찼으면 409가 온다
 */
/** foodAdded는 foodName을 보냈을 때만 온다. 먹도감에 새로 담았으면 true, 있던 음식이면 false다 */
export type TBucketSaved = IBucketItem & { foodAdded?: boolean };

export const createBucket = (input: { title: string; categories: TBucketCategory[]; foodName?: string; place?: IPlace }) =>
  request<TBucketSaved>("/api/bucket", { method: "POST", body: JSON.stringify(input) });

/**
 * place를 안 보내면 붙여 둔 위치를 그대로 두고, null이면 뗀다. 떼거나 바꿔도 먼저 꽂은 깃발은 지도에 남는다.
 * foodName은 먹도감 음식과 아직 잇지 않은 버킷리스트에만 듣는다
 */
export const updateBucket = (id: string, input: { title: string; categories: TBucketCategory[]; foodName?: string; place?: IPlace | null }) =>
  request<TBucketSaved>(`/api/bucket/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const setBucketDone = (id: string, done: boolean) =>
  request<IBucketItem>(`/api/bucket/${id}/done`, { method: "PUT", body: JSON.stringify({ done }) });

export const deleteBucket = (id: string) => request<void>(`/api/bucket/${id}`, { method: "DELETE" });

/** 먹도감의 음식 하나. 두 사람이 같이 담고 고친다 */
export interface IFoodItem {
  id: string;
  authorId: string;
  name: string;
  /** 안 적었으면 빈 문자열이다 */
  memo: string;
  createdAt: string;
  /** 같이 먹은 날(YYYY-MM-DD). 아직 안 먹었으면 null */
  eatenOn: string | null;
  photo: IPhoto | null;
  categories: TFoodCategory[];
  /** 먹었거나 먹으러 갈 곳. 안 골랐으면 null */
  place: IPlace | null;
  /** 이 음식과 이은 버킷리스트. 예전 서버는 보내지 않는다 */
  bucket?: IBucketLink | null;
}

export type TFoodCategory = "korean" | "western" | "chinese" | "japanese" | "asian" | "dessert";

export interface IFoodInput {
  name: string;
  memo: string;
  eatenOn: string | null;
  categories: TFoodCategory[];
  place: IPlace | null;
}

/** 담은 순서대로 온다. 이 순서가 도감 번호다 */
export const listFoods = () => request<{ items: IFoodItem[] }>("/api/foods");

export const createFood = (input: IFoodInput) => request<IFoodItem>("/api/foods", { method: "POST", body: JSON.stringify(input) });

export const updateFood = (id: string, input: IFoodInput) => request<IFoodItem>(`/api/foods/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const deleteFood = (id: string) => request<void>(`/api/foods/${id}`, { method: "DELETE" });

/** 사진은 한 장이라 이미 있으면 바뀐다. 원본을 그대로 보내면 서버가 줄여서 저장한다 */
export const uploadFoodPhoto = (id: string, file: File) =>
  request<IFoodItem>(`/api/foods/${id}/photo`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deleteFoodPhoto = (id: string) => request<IFoodItem>(`/api/foods/${id}/photo`, { method: "DELETE" });

/** 상대가 나에게 한 일 하나. 문구는 푸시와 같다 */
export interface IInboxItem {
  id: string;
  kind: TPushKind;
  /** 없으면 빈 문자열 */
  title: string;
  body: string;
  /** 누르면 여는 화면 주소 */
  path: string;
  createdAt: string;
  unread: boolean;
}

/** 최근 40개까지 온다 */
export const getInbox = () => request<{ items: IInboxItem[]; unread: number }>("/api/inbox");

export const markInboxRead = () => request<void>("/api/inbox/read", { method: "POST" });

export const deleteInboxItem = (id: string) => request<void>(`/api/inbox/${id}`, { method: "DELETE" });

/** 셋 다 비우면 받은 선물을 모두 열어 본 것으로 둔다 */
export const markGiftsSeen = (ids: string[] = [], grantIds: string[] = [], petGiftIds: string[] = []) =>
  request<void>("/api/gifts/seen", { method: "POST", body: JSON.stringify({ ids, grantIds, petGiftIds }) });

export interface ILatLng {
  lat: number;
  lng: number;
}

/** 지도에서 보낸 것. 출발할 때의 두 사람 위치(from, to) 사이 실 위로 간다 */
export interface IMapTrip {
  id: string;
  traveler: TTravelerId;
  fromMe: boolean;
  from: ILatLng;
  to: ILatLng;
  distanceKm: number;
  startedAt: string;
  arrivesAt: string;
  /** 마주 오던 것과 만나 멈추는 때들. 만날 때마다 거기서 meetPauseSeconds만큼 머물고, 다시 갈 때 밀린 길을 meetBoostSeconds 안에 따라잡는다. 예전 서버는 보내지 않는다 */
  pauses?: string[];
  /** 내가 보낸 것이면 완주했을 때 받을 실타래. 오늘 이 수단으로 이미 받았거나 상대가 보낸 것이면 0이다 */
  reward: number;
  /** 실을 따라 지나는 시/군/구. 예전 서버는 보내지 않고, 출발할 때 구하지 못했으면 비어 있다 */
  regions?: ITripRegion[];
}

/** 실을 따라 간 몫이 from(0~1)부터 다음 구간 전까지 지나는 시/군/구. name이 비면 바다 위나 해외다 */
export interface ITripRegion {
  from: number;
  name: string;
}

export interface IMapState {
  /** 서버의 지금. 기기 시계와 차이를 맞춰 두 사람 화면에서 마커가 같은 자리에 있게 한다 */
  now: string;
  trips: IMapTrip[];
  /** 두 사람이 보낸 것이 가는 중에 실 위에서 만나는 때와 자리 */
  meeting: { id: string; metAt: string; at: ILatLng } | null;
  /** 지금 거리로 수단마다 완주하면 받을 실타래. 두 사람 위치가 없으면 비어 있다 */
  rewards: { traveler: TTravelerId; points: number; rewardedToday: boolean }[];
  /** 만났을 때 두 사람이 하루 한 번 받는 실타래 */
  meetPoints: number;
  /** 만남 보상을 하루에 받을 수 있는 횟수. 예전 서버는 보내지 않는다 */
  meetRewardsPerDay?: number;
  /** 만나서 머무는 시간(초). 예전 서버는 보내지 않는다 */
  meetPauseSeconds?: number;
  /** 다시 갈 때 머문 시간만큼 밀린 길을 부스터로 따라잡는 시간(초). 예전 서버는 보내지 않는다 */
  meetBoostSeconds?: number;
  /** 두 사람이 지도에 꽂아 둔 깃발. 꽂은 순서이고 예전 서버는 보내지 않는다 */
  flags?: IMapFlag[];
  /** 상대가 위치 공유를 켜 둔 동안의 기기 위치. 공유하지 않으면 null이다. 켠 동안에는 변경 스트림으로 바로 바뀐다(changes.ts) */
  partnerLive?: ILiveLocation | null;
}

/** 지도에 꽂은 깃발. 주소 검색에서 고른 곳이고 두 사람이 같이 본다 */
export interface IMapFlag {
  id: string;
  /** 검색 결과의 이름이거나 꽂은 사람이 고쳐 쓴 이름 */
  name: string;
  /** 검색 결과의 주소. 없으면 빈 문자열 */
  address: string;
  lat: number;
  lng: number;
  /** 내가 꽂은 것인지 */
  mine: boolean;
  /** 깃발을 눌러 고른 색(#rrggbb). 고르지 않았으면 빈 문자열이고 꽂은 사람의 색으로 그린다. 예전 서버는 보내지 않는다 */
  color?: string;
  /** 두 사람이 남긴 메모. 없으면 빈 문자열이고 예전 서버는 보내지 않는다 */
  memo?: string;
  /** 깃발에 단 표시. FLAG_MARKS 순서이고 예전 서버는 보내지 않는다 */
  marks?: TFlagMark[];
  /** 이 깃발과 이은 버킷리스트. 예전 서버는 보내지 않는다 */
  bucket?: IBucketLink | null;
}

/** 깃발에 다는 표시. 서버 map_flags.go의 flagMarkOrder와 같은 순서다 */
export const FLAG_MARKS = ["visited", "star", "heart"] as const;

export type TFlagMark = (typeof FLAG_MARKS)[number];

export const getMap = () => request<IMapState>("/api/map");

/** 고른 수단을 상대에게 보낸다. 가는 중인 것이 있으면 끝내고 새로 보낸다. 도착한 것을 아직 누르지 않았으면 409가 온다 */
export const startTrip = (traveler: TTravelerId) =>
  request<IMapState>("/api/map/trips", { method: "POST", body: JSON.stringify({ traveler }) });

/** 주소 검색에서 고른 곳에 깃발을 꽂는다. 커플마다 50개까지이고 넘으면 409가 온다 */
export type TPlantFlag = Pick<IMapFlag, "name" | "address" | "lat" | "lng"> & { color: string; memo: string };

/** 깃발을 꽂는다. color가 비었으면 꽂은 사람의 색을 따른다 */
export const plantFlag = (flag: TPlantFlag) =>
  request<IMapState>("/api/map/flags", { method: "POST", body: JSON.stringify(flag) });

/** 깃발 색을 바꾼다. 빈 문자열이면 꽂은 사람의 색으로 되돌린다. 상대가 꽂은 것도 바꿀 수 있다 */
export const setFlagColor = (id: string, color: string) =>
  request<IMapState>(`/api/map/flags/${id}/color`, { method: "PUT", body: JSON.stringify({ color }) });

/** 깃발 메모를 고친다. 빈 문자열이면 지운다. 상대가 꽂은 것도 고칠 수 있다 */
export const setFlagMemo = (id: string, memo: string) =>
  request<IMapState>(`/api/map/flags/${id}/memo`, { method: "PUT", body: JSON.stringify({ memo }) });

/** 깃발에 단 표시를 통째로 바꾼다. 빈 배열이면 모두 뗀다. 상대가 꽂은 것도 바꿀 수 있다 */
export const setFlagMarks = (id: string, marks: TFlagMark[]) =>
  request<IMapState>(`/api/map/flags/${id}/marks`, { method: "PUT", body: JSON.stringify({ marks }) });

/** 깃발 이름을 고친다. 상대가 꽂은 것도 고칠 수 있다 */
export const renameFlag = (id: string, name: string) =>
  request<IMapState>(`/api/map/flags/${id}/name`, { method: "PUT", body: JSON.stringify({ name }) });

/** 깃발을 뽑는다. 상대가 꽂은 것도 뽑을 수 있다 */
export const removeFlag = (id: string) => request<IMapState>(`/api/map/flags/${id}`, { method: "DELETE" });

export interface ILiveLocation extends ILatLng {
  /** 바라보는 방향(북쪽에서 시계 방향 도). 모르면 null이다 */
  heading: number | null;
  /** 서버가 받은 때(ISO) */
  at: string;
}

/** 내 지금 위치를 상대 지도에 보여 준다. 공유를 켠 동안 위치가 바뀌거나 1분이 지날 때마다 보낸다 */
export const shareLive = (at: ILatLng & { heading?: number }) =>
  request<void>("/api/map/live", { method: "PUT", body: JSON.stringify({ lat: at.lat, lng: at.lng, heading: at.heading ?? null }) });

/** 위치 공유를 멈춘다. 서버도 2분 넘게 새 위치가 없으면 지운다 */
export const stopLive = () => request<void>("/api/map/live", { method: "DELETE" });

/** 도착한 내 것을 눌러 완주를 확인한다. reward는 이번에 받은 실타래이고 오늘 그 수단으로 이미 받았으면 0이다 */
export const claimTrip = (id: string) => request<{ reward: number; points: number; map: IMapState }>(`/api/map/trips/${id}/claim`, { method: "POST" });

/** 이번 주 출석. 요일마다 정한 실타래를 하루 한 번 받는다 */
export interface IAttendance {
  /** 이번 주 월요일부터 일요일까지 */
  week: { day: string; label: string; points: number; claimed: boolean; isToday: boolean }[];
  todayPoints: number;
  claimedToday: boolean;
}

export const getAttendance = () => request<IAttendance>("/api/attendance");

/** 오늘 출석 보상을 받는다. 이미 받았으면 409가 온다 */
export const claimAttendance = () => request<{ attendance: IAttendance; claimed: number; points: number }>("/api/attendance", { method: "POST" });
