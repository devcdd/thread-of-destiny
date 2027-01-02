import { useEffect, useState, useSyncExternalStore } from "react";
import { isVenueId, type TVenueId } from "@/features/pet/meet/venueIds";
import type { TStatsWho } from "@/features/stats/api";
import { pageScrollY, scrollPageTo } from "@/shared/lib/bodyLock";
import { hasNewVersion } from "./appVersion";
import { goBack, markUpward, underPath, upwardMoveOf } from "./screenStack";

// 화면을 주소로 나눠서, 앱의 자체 탭바도 같은 주소를 열어 화면을 바꿀 수 있게 한다.
// 화면이 몇 개 안 돼서 라우터 라이브러리 없이 history API만 쓴다.

/** 휴대폰 폭에서 끄적끄적의 어느 사람 칸을 볼지 */
export type TDiarySide = "mine" | "partner";

/** 설정의 안쪽 화면. 주소는 /settings/<묶음>이다 */
const SETTINGS_SECTIONS = ["profile", "couple", "location", "notifications", "display", "account"] as const;
export type TSettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** 설정의 안쪽 화면을 열 때 바로 내려갈 칸과 그 칸이 있는 화면 */
const SETTINGS_FOCUS_SECTIONS = { "started-on": "couple", birthday: "couple", location: "location" } as const satisfies Record<string, TSettingsSection>;
export type TSettingsFocus = keyof typeof SETTINGS_FOCUS_SECTIONS;
const isSettingsFocus = (value: string | null): value is TSettingsFocus => value !== null && Object.hasOwn(SETTINGS_FOCUS_SECTIONS, value);

export type TPolicyPage = "privacy" | "terms" | "support" | "account-deletion";

/** 연인 키우기를 열 때 바로 펼칠 탭. look은 외형, home은 집 꾸미기, shop은 상점이다 */
export type TPetTab = "look" | "home" | "shop";

/** 밸런스게임에서 볼 칸. results는 둘 다 고른 결과, waiting은 한 명만 고른 것이다. 없으면 고르는 칸이다 */
export type TBalanceView = "results" | "waiting";

export type TRoute =
  | { name: "diary"; day?: string; side?: TDiarySide; comment?: string; write?: true; answers?: true }
  | { name: "calendar"; day?: string; schedule?: string; subscribe?: true; search?: true }
  | { name: "calendar-new"; day?: string; until?: string; question?: string; fromPhone?: true }
  | { name: "calendar-edit"; id: string; day?: string }
  | { name: "chat"; message?: string; question?: string }
  | { name: "decide"; archived: boolean }
  | { name: "decide-new"; example?: string }
  | { name: "balance"; view?: TBalanceView }
  | { name: "bucket"; item?: string }
  | { name: "question"; id: string }
  | { name: "kakao-callback" }
  | { name: "invite" }
  | { name: "patch-notes" }
  | { name: "policy"; page: TPolicyPage }
  | { name: "admin" }
  | { name: "settings"; section?: TSettingsSection; focus?: TSettingsFocus }
  | { name: "stats" }
  | { name: "stats-entries"; who?: TStatsWho }
  | { name: "stats-answers"; who?: TStatsWho }
  | { name: "stats-photos"; who?: TStatsWho }
  | { name: "stats-voices"; who?: TStatsWho }
  | { name: "map"; food?: string; play?: string; flag?: string; place?: string; travel?: true; register?: true }
  | { name: "gifts" }
  | { name: "gift-box"; item?: string }
  | { name: "gift-shop"; pass?: true }
  | { name: "foods"; item?: string }
  | { name: "food"; id: string; comment?: string }
  | { name: "food-edit"; id: string }
  | { name: "plays"; item?: string }
  | { name: "booth"; sheet?: string }
  | { name: "booth-new"; edit?: string; jam?: string; preset?: string; draft?: string }
  | { name: "booth-jam"; id: string }
  | { name: "pet"; mine: boolean; tab?: TPetTab; items?: string[] }
  | { name: "pet-meet"; at?: TVenueId };

const ID_PATTERN = /^[0-9a-f-]{36}$/;
const PET_ITEM_PATTERN = /^[a-z]+:[a-z0-9]+$/;
const MAP_PATH = "/settings/map";

/**
 * 설정이 한 화면이던 때의 /settings?focus=는 그 칸이 있는 안쪽 화면의 주소로 바꾼다. 서버가 만드는 알림과 이미 받은 소식에 이 주소가 남아 있다.
 * focus를 주소에서 빼면 설정 첫 화면이 되어 버려서, parseRoute에서 읽기만 하지 않고 기록에 남기는 주소부터 바꾼다
 */
export const movedPathOf = (url: string) => {
  const [path = "", search = ""] = url.split("?");
  if (path !== "/settings" && path !== "/settings/") return url;
  const focus = new URLSearchParams(search).get("focus");
  return isSettingsFocus(focus) ? `/settings/${SETTINGS_FOCUS_SECTIONS[focus]}?focus=${focus}` : url;
};

/**
 * path에 쿼리스트링이 붙어 있어도 된다. 끄적끄적과 캘린더, 새 일정은 ?day=YYYY-MM-DD로 날짜를, 일정 고치기는 ?day=로 지금 연 회차의 날짜를,
 * 질문 목록은 ?view=archived로 보관함을, 밸런스게임은 ?view=results|waiting으로 볼 칸을(답이 열렸다는 푸시 주소), 연인 키우기는 ?view=mine으로 내 캐릭터를, ?tab=look|home|shop으로 바로 펼칠 탭을, 꾸미기 탭에서는 ?item=<상품 id,…>로 표시할 받은 선물을 받는다.
 * 끄적끄적은 ?side=mine|partner로 볼 사람 칸도, ?comment=<댓글 id>로 내려가 강조할 댓글도 받는다(푸시 주소).
 * ?write=1이면 오늘 글쓰기 에디터를 바로 연다(위젯 주소). ?answers=1이면 그날 오늘의 질문 답 창을 바로 연다(답 알림 주소)
 * 지도는 ?food=<음식 id>로 먹도감 음식을, ?play=<작품 id>로 놀도감 작품을, ?flag=<깃발 id>로 깃발을, ?place=<일정 장소 id>로 일정 장소를 받아 그 자리로 간다(깃발 푸시 주소).
 * ?travel=1이면 꺼 둔 운명의 실을 켜고 연다(찾아가기 푸시 주소). ?register=1이면 내 위치를 등록하는 창을 바로 연다(등록해 달라는 푸시 주소).
 * 캘린더는 ?subscribe=1이면 구독 창을 바로 연다(구독 주소 푸시 주소). ?search=1이면 일정 검색을 연다. 검색을 기록에 쌓아서 뒤로 가면 검색만 닫힌다. 설정의 안쪽 화면은 ?focus=started-on|birthday|location으로 내려가 강조할 칸을 받는다(이어진 첫 주의 할 일 목록 주소). 선물 상점은 ?view=pass로 이용권 칸까지 내려간다.
 * 버킷리스트와 먹도감, 놀도감, 내 선물함은 ?item=<항목 id>로, 캘린더는 ?schedule=<일정 id>로, 채팅은 ?message=<메시지 id>로 내려가 강조할 항목을 받는다(푸시 주소)
 * 채팅은 ?question=<질문 id>로 보낼 메시지에 붙일 질문도 받는다.
 * 새 일정은 ?until=YYYY-MM-DD로 여러 날 일정이 끝나는 날을(?day=보다 뒤일 때만), ?question=<질문 id>로 정하자에서 정한 것을, 새 질문은 ?example=<예시 id>로 예시를 받아 폼을 채워서 연다.
 */
export const parseRoute = (url: string): TRoute => {
  const [path = "", search = ""] = url.split("?");
  const params = new URLSearchParams(search);
  const day = params.get("day");
  const validDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined;
  const idOf = (name: string) => {
    const value = params.get(name);
    return value && ID_PATTERN.test(value) ? value : undefined;
  };
  const item = idOf("item");
  const validItem = item ? { item } : {};
  if (path === "/calendar" || path === "/calendar/") {
    const schedule = idOf("schedule");
    return {
      name: "calendar",
      ...(validDay ? { day: validDay } : {}),
      ...(validDay && schedule ? { schedule } : {}),
      ...(params.get("subscribe") === "1" ? { subscribe: true as const } : {}),
      ...(params.get("search") === "1" ? { search: true as const } : {}),
    };
  }
  if (path === "/calendar/new") {
    const question = idOf("question");
    const until = params.get("until");
    const validUntil = validDay && until && /^\d{4}-\d{2}-\d{2}$/.test(until) && until > validDay ? until : undefined;
    return { name: "calendar-new", ...(validDay ? { day: validDay } : {}), ...(validUntil ? { until: validUntil } : {}), ...(question ? { question } : {}), ...(params.get("from") === "phone" ? { fromPhone: true as const } : {}) };
  }
  const schedule = /^\/calendar\/([0-9a-f-]{36})\/edit$/.exec(path);
  if (schedule) return { name: "calendar-edit", id: schedule[1]!, ...(validDay ? { day: validDay } : {}) };
  // 질문 목록이 /decide에 있었다. 예전 보관함 주소는 계속 받는다.
  const isArchived = params.get("view") === "archived";
  if (path === "/decide/questions" || ((path === "/decide" || path === "/decide/") && isArchived)) return { name: "decide", archived: isArchived };
  if (path === "/decide" || path === "/decide/") {
    const message = idOf("message");
    const question = idOf("question");
    return { name: "chat", ...(message ? { message } : {}), ...(question ? { question } : {}) };
  }
  if (path === "/decide/new") {
    const example = params.get("example");
    return { name: "decide-new", ...(example ? { example } : {}) };
  }
  if (path === "/decide/balance") {
    const view = params.get("view");
    return { name: "balance", ...(view === "results" || view === "waiting" ? { view } : {}) };
  }
  // 버킷리스트는 소곤소곤 탭에 있었다. 예전 주소가 이미 보낸 알림과 소식에 남아 있어서 계속 받는다.
  if (path === "/gifts/bucket" || path === "/decide/bucket" || path === "/decide/bucket/") return { name: "bucket", ...validItem };
  if (path === "/auth/kakao") return { name: "kakao-callback" };
  if (path === "/invite") return { name: "invite" };
  if (path === "/patch-notes") return { name: "patch-notes" };
  if (path === "/privacy" || path === "/terms" || path === "/support" || path === "/account-deletion") return { name: "policy", page: path.slice(1) as TPolicyPage };
  if (path === "/settings" || path === "/settings/") return { name: "settings" };
  const section = SETTINGS_SECTIONS.find(each => path === `/settings/${each}`);
  if (section) {
    const focus = params.get("focus");
    return { name: "settings", section, ...(isSettingsFocus(focus) && SETTINGS_FOCUS_SECTIONS[focus] === section ? { focus } : {}) };
  }
  if (path === "/admin" || path === "/admin/") return { name: "admin" };
  if (path === "/settings/stats") return { name: "stats" };
  const who = params.get("who");
  const validWho: { who?: TStatsWho } = who === "mine" || who === "partner" ? { who } : {};
  if (path === "/settings/stats/entries") return { name: "stats-entries", ...validWho };
  if (path === "/settings/stats/answers") return { name: "stats-answers", ...validWho };
  if (path === "/settings/stats/photos") return { name: "stats-photos", ...validWho };
  if (path === "/settings/stats/voices") return { name: "stats-voices", ...validWho };
  const food = idOf("food");
  const validFood = food ? { food } : {};
  const play = idOf("play");
  const validPlay = play ? { play } : {};
  const flag = idOf("flag");
  const validFlag = flag ? { flag } : {};
  const place = idOf("place");
  const validPlace = place ? { place } : {};
  if (path === MAP_PATH) {
    const opens = { ...(params.get("travel") === "1" ? { travel: true as const } : {}), ...(params.get("register") === "1" ? { register: true as const } : {}) };
    return { name: "map", ...validFood, ...validPlay, ...validFlag, ...validPlace, ...opens };
  }
  if (path === "/gifts" || path === "/gifts/") return { name: "gifts" };
  if (path === "/gifts/box") return { name: "gift-box", ...validItem };
  if (path === "/gifts/shop") return { name: "gift-shop", ...(params.get("view") === "pass" ? { pass: true as const } : {}) };
  if (path === "/gifts/foods") return { name: "foods", ...validItem };
  const foodPath = /^\/gifts\/foods\/([0-9a-f-]{36})(\/edit)?\/?$/.exec(path);
  if (foodPath) {
    const comment = idOf("comment");
    return foodPath[2] ? { name: "food-edit", id: foodPath[1]! } : { name: "food", id: foodPath[1]!, ...(comment ? { comment } : {}) };
  }
  if (path === "/gifts/plays") return { name: "plays", ...validItem };
  const sheet = idOf("sheet");
  if (path === "/gifts/booth") return { name: "booth", ...(sheet ? { sheet } : {}) };
  const edit = idOf("edit");
  const jam = idOf("jam");
  const preset = idOf("preset");
  const draft = idOf("draft");
  if (path === "/gifts/booth/new") return { name: "booth-new", ...(edit ? { edit } : jam ? { jam } : preset ? { preset } : draft ? { draft } : {}) };
  const jamPath = /^\/gifts\/booth\/jam\/([0-9a-f-]{36})$/.exec(path);
  if (jamPath) return { name: "booth-jam", id: jamPath[1]! };
  if (path === "/gifts/pet/meet") {
    const at = params.get("at");
    return { name: "pet-meet", ...(isVenueId(at) ? { at } : {}) };
  }
  if (path === "/gifts/pet") {
    const tab = params.get("tab");
    const items = (params.get("item") ?? "").split(",").filter(id => PET_ITEM_PATTERN.test(id));
    const opens = tab === "look" || tab === "home" || tab === "shop" ? { tab, ...(items.length > 0 ? { items } : {}) } : {};
    return { name: "pet", mine: params.get("view") === "mine", ...opens };
  }
  // 질문 안의 대화가 /chat에 있었다. 예전 대화는 질문 화면에 있고, 이미 보낸 알림과 소식의 주소는 계속 받는다.
  const match = /^\/decide\/([0-9a-f-]{36})(\/chat)?\/?$/.exec(path);
  if (match) return { name: "question", id: match[1]! };
  const side = params.get("side");
  const comment = idOf("comment");
  return {
    name: "diary",
    ...(validDay ? { day: validDay } : {}),
    ...(side === "mine" || side === "partner" ? { side } : {}),
    ...(comment ? { comment } : {}),
    ...(params.get("write") === "1" ? { write: true as const } : {}),
    ...(params.get("answers") === "1" ? { answers: true as const } : {}),
  };
};

/** 같은 출처 안의 경로인지. //host나 /\host는 브라우저가 다른 사이트 주소로 읽어서 거절한다 */
export const isSameOriginPath = (path: string) => path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");

const listeners = new Set<() => void>();

// history.length는 카카오 로그인처럼 다른 사이트에 다녀온 기록까지 세서, 이 문서 안에서 쌓은 깊이를 state에 따로 적는다.
export const historyDepth = () => {
  const depth = (history.state as { depth?: unknown } | null)?.depth;
  return typeof depth === "number" ? depth : 0;
};

const isChatPath = (path: string) => parseRoute(path).name === "chat";

/** 지금 화면이나 그 아래에 쌓인 채팅의 depth. 기록에 채팅이 없으면 undefined다 */
const chatDepth = () => {
  if (isChatPath(location.pathname + location.search)) return historyDepth();
  const chat = (history.state as { chat?: unknown } | null)?.chat;
  return typeof chat === "number" ? chat : undefined;
};

/** 뒤로 가면 이 문서의 앞 화면으로 돌아가는지. 처음 연 화면이면 false다 */
export const canGoBack = () => historyDepth() > 0;

/** 하단 앱바가 보이는 탭의 첫 화면. 이 화면에서는 뒤로 가기 대신 탭으로 옮긴다. 채팅은 앱바 없이 나가기 버튼으로 나가서 넣지 않는다 */
export const isTabRoot = (route: TRoute) => ["diary", "calendar", "gifts"].includes(route.name);

let leavingScrollY = 0;

/** 마지막 navigate가 떠난 화면의 스크롤. navigate가 맨 위로 올리기 전에 적어 둔다 */
export const lastLeavingScrollY = () => leavingScrollY;

type TLeaveGuard = (leave: () => void) => void;

let leaveGuard: TLeaveGuard | undefined;
const guardListeners = new Set<() => void>();
const subscribeGuard = (listener: () => void) => {
  guardListeners.add(listener);
  return () => void guardListeners.delete(listener);
};

/**
 * 쓰던 내용이 있는 화면이 건다. 걸려 있는 동안 navigate와 openTab은 화면을 바꾸지 않고 guard에 넘기고, guard가 leave를 부르면 그때 옮긴다.
 * undefined를 넘기면 푼다. 브라우저의 뒤로 가기 버튼은 막지 못한다
 */
export const setLeaveGuard = (guard: TLeaveGuard | undefined) => {
  leaveGuard = guard;
  guardListeners.forEach(listener => listener());
};

export const hasLeaveGuard = () => leaveGuard !== undefined;

export const useHasLeaveGuard = () => useSyncExternalStore(subscribeGuard, hasLeaveGuard);

const guarded = (leave: () => void) => {
  if (!leaveGuard) return false;
  leaveGuard(() => {
    setLeaveGuard(undefined);
    leave();
  });
  return true;
};

const replaceUpward = (path: string) => {
  markUpward(path);
  navigate(path, { replace: true });
};

/**
 * 앞 화면이 있으면 그리로 가고, 주소로 바로 열었으면 지금 기록을 fallback으로 바꾼다.
 * 새로 쌓으면 그 화면에서 밀어서 뒤로 갈 때 방금 떠난 화면이 다시 나온다
 */
export const goBackOr = (fallback: string) => () => (canGoBack() ? goBack() : replaceUpward(fallback));

/** goBackOr와 같지만 쓰던 내용이 있으면 버릴지 먼저 묻는다. 화면의 버튼이 아닌 곳에서 뒤로 갈 때 쓴다 */
export const askGoBackOr = (fallback: string) => {
  const leave = goBackOr(fallback);
  if (!guarded(leave)) leave();
};

/**
 * 윗 단계 화면인 path로 돌아간다. 바로 앞 화면이 그 주소면 뒤로 가서 보던 자리 그대로 꺼내고,
 * 알림이나 다른 화면에서 건너왔으면 지금 기록을 그 주소로 바꾼다. 채팅은 더 아래에 쌓여 있어도 그 자리로 돌아간다
 */
export const goUpTo = (path: string) => {
  if (upwardMoveOf(path, underPath()) === "back") return goBack();
  const chat = chatDepth();
  if (!isChatPath(path) || chat === undefined || chat >= historyDepth()) return replaceUpward(path);
  markUpward(path);
  navigate(path);
};

/**
 * 방금 지운 것을 고치던 화면에서, 밑에 쌓인 그것의 화면(parent)까지 한 번에 닫는다. 하나씩 닫으면 지워진 화면이 잠깐 보인다.
 * parent가 바로 밑에 없거나 그 밑에 아무것도 없으면 fallback을 연다
 */
export const closeWithParent = (parent: string, fallback: string) => {
  if (underPath()?.split("?")[0] !== parent) return replaceUpward(fallback);
  if (historyDepth() >= 2) return history.go(-2);
  rewindTo(0, fallback);
};

// 탭 첫 화면을 떠날 때의 스크롤. 다른 탭에 다녀와 그 첫 화면을 새로 그릴 때 되살린다.
const tabRootScrolls = new Map<string, number>();

/** 탭 첫 화면 path를 마지막으로 떠날 때의 스크롤. 떠난 적이 없으면 0이다 */
export const rememberedTabScroll = (path: string) => tabRootScrolls.get(path) ?? 0;

/** 쿼리스트링까지 붙여 넘길 수 있다(예: /invite?code=…) */
export const navigate = (path: string, { replace = false } = {}) => go(path, { replace, remembersScroll: true });

/** remembersScroll이 false면 떠나는 탭 첫 화면의 스크롤을 적지 않는다. 기록을 되돌린 직후에는 창이 아직 앞 화면의 스크롤을 들고 있다 */
const go = (requested: string, { replace, remembersScroll }: { replace: boolean; remembersScroll: boolean }) => {
  if (!isSameOriginPath(requested)) return;
  const path = movedPathOf(requested);
  const currentPath = location.pathname + location.search;
  if (path === currentPath) return;
  if (guarded(() => go(path, { replace, remembersScroll }))) return;
  const chat = chatDepth();
  // 채팅이 두 번 쌓이면 나가기를 눌러도 다시 소곤소곤이 나와서, 아래에 있는 채팅으로 돌아간다.
  if (!replace && isChatPath(path) && chat !== undefined && chat < historyDepth()) return rewindTo(chat, path);
  const previousPathname = location.pathname;
  // 창을 닫자마자 옮기면 창이 붙잡은 body가 아직 풀리지 않아서 window.scrollY가 0이다.
  leavingScrollY = pageScrollY();
  if (remembersScroll && isTabRoot(parseRoute(currentPath))) tabRootScrolls.set(currentPath, leavingScrollY);
  const depth = historyDepth();
  // 지도와 채팅을 보다가 누른 그 화면의 알림은 같은 화면에서 자리만 옮긴다. 기록을 쌓으면 나가기를 두 번 눌러야 떠난다.
  const staysOnMap = previousPathname === MAP_PATH && path.split("?")[0] === MAP_PATH;
  const staysOnChat = isChatPath(currentPath) && isChatPath(path);
  const isReplacing = replace || staysOnMap || staysOnChat;
  const nextDepth = isReplacing ? depth : depth + 1;
  const nextChat = isChatPath(path) ? nextDepth : chat !== undefined && chat < nextDepth ? chat : undefined;
  const state = { depth: nextDepth, ...(nextChat !== undefined && { chat: nextChat }) };
  if (isReplacing) history.replaceState(state, "", path);
  else history.pushState(state, "", path);
  // 새 배포가 있으면 화면을 옮기는 김에 새로 불러온다. 기록을 먼저 쌓고 그 자리를 다시 불러와서 새 문서도 depth를 이어받는다.
  // 주소로 새 문서를 열면 depth가 0이 되어 밀어서 뒤로 가기가 꺼지고, 머리의 뒤로 가기가 윗 단계를 새로 쌓는다.
  if (hasNewVersion()) return location.reload();
  // 다른 화면으로 옮기면 맨 위에서 시작한다. 같은 화면에서 ?day=만 바꿀 때는 보던 자리에 둔다.
  if (location.pathname !== previousPathname) scrollPageTo(0);
  listeners.forEach(listener => listener());
};

/**
 * 지금 주소에서 쿼리 값 하나를 뺀다. 알림 주소가 가리킨 항목을 한 번 쓴 뒤 주소에 남기지 않을 때 쓴다.
 * 같은 화면에 머물러서 leave guard를 거치지 않고, 기록을 쌓지 않으며 스크롤도 그대로 둔다
 */
export const dropQueryParam = (name: string) => {
  const params = new URLSearchParams(location.search);
  if (!params.has(name)) return;
  params.delete(name);
  const search = params.toString();
  history.replaceState({ ...(history.state as object | null), depth: historyDepth() }, "", location.pathname + (search ? `?${search}` : ""));
  listeners.forEach(listener => listener());
};

/** 앱을 옮겨진 주소로 바로 열었으면 지금 기록을 새 주소로 바꾼다. 화면을 그리기 전에 한 번 부른다 */
export const replaceMovedPath = () => {
  const path = location.pathname + location.search;
  const moved = movedPathOf(path);
  if (moved !== path) history.replaceState(history.state, "", moved);
};

let pendingPath: string | undefined;

/** 기록을 depth까지 되돌리고 그 자리를 path로 바꾼다 */
const rewindTo = (depth: number, path: string) => {
  // history.go는 popstate가 와야 끝나서, 그 사이 다시 누르면 마지막에 누른 주소만 연다.
  const isWaiting = pendingPath !== undefined;
  pendingPath = path;
  if (isWaiting) return;
  const onPop = () => {
    window.removeEventListener("popstate", onPop);
    const target = pendingPath ?? path;
    pendingPath = undefined;
    go(target, { replace: true, remembersScroll: false });
  };
  window.addEventListener("popstate", onPop);
  history.go(depth - historyDepth());
};

/**
 * 탭을 옮길 때마다 쌓인 기록을 처음 자리까지 되돌리고 그 자리를 탭 주소로 바꾼다.
 * 기록이 남으면 뒤로 가기가 이미 떠난 화면이나 같은 탭으로 가서, 앱 탭바처럼 탭마다 새로 시작한다.
 * 소곤소곤만 보던 화면 위에 쌓아서, 나가기를 누르면 그 화면으로 돌아간다.
 * 지금 탭의 첫 화면에서 그 탭을 다시 누르면 맨 위로 올린다. 앱의 탭바도 같은 탭을 다시 누르면 같은 주소로 이 함수를 부른다
 */
export const openTab = (path: string) => {
  if (isChatPath(path)) return navigate(path);
  const depth = historyDepth();
  if (depth === 0 && path === location.pathname + location.search) {
    const reducesMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducesMotion ? "auto" : "smooth" });
    return;
  }
  if (guarded(() => openTab(path))) return;
  if (depth === 0) return navigate(path, { replace: true });
  rewindTo(0, path);
};

export const useRoute = () => {
  const [path, setPath] = useState(location.pathname + location.search);
  useEffect(() => {
    const update = () => setPath(location.pathname + location.search);
    listeners.add(update);
    window.addEventListener("popstate", update);
    // 안쪽 화면의 effect가 먼저 돌아서, 구독하기 전에 이미 주소를 바꿨을 수 있다(dropQueryParam).
    update();
    return () => {
      listeners.delete(update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return parseRoute(path);
};
