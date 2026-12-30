import { callNative, HAS_NATIVE_BRIDGE, onNative } from "./shell";

// iOS 앱(apps/ios/ThreadOfDestiny/NativeFeatures.swift)과 Android 앱(apps/android의 NativeFeatures.kt)이 열어 둔 기능. 앱 버전마다 되는 기능이 달라서
// appInfo의 capabilities에 있는 것만 보낸다. 브라우저나 예전 앱에서는 아무것도 하지 않고 undefined를 돌려준다.

export interface IAppInfo {
  platform: "ios" | "android";
  version: string;
  build: string;
  systemVersion: string;
  capabilities: string[];
  pushPermission: "notDetermined" | "denied" | "authorized" | "provisional" | "ephemeral";
}

let infoPromise: Promise<IAppInfo | undefined> | undefined;

/** 알림 권한은 바뀔 수 있어서 fresh로 다시 물을 수 있다 */
export const getAppInfo = ({ fresh = false } = {}) => {
  if (!HAS_NATIVE_BRIDGE) return Promise.resolve(undefined);
  if (fresh || !infoPromise) infoPromise = callNative<IAppInfo>({ type: "appInfo" }).catch(() => undefined);
  return infoPromise;
};

export const supports = async (capability: string) => (await getAppInfo())?.capabilities.includes(capability) ?? false;

const send = async <T = void>(message: { type: string; [key: string]: unknown }) =>
  (await supports(message.type)) ? callNative<T>(message) : undefined;

export type TPhoneCalendarStatus = "granted" | "denied" | "undetermined";

/** 휴대폰에 등록된 캘린더 하나. account는 iCloud나 Google 계정 이름이다 */
export interface IPhoneCalendar {
  id: string;
  title: string;
  account: string;
  /** #rrggbb */
  color: string;
  /** 일정을 추가할 수 있는지. 읽기만 하는 앱은 주지 않는다 */
  isWritable?: boolean;
}

/** 휴대폰 캘린더에 저장할 때. 종일 일정의 endsOn은 마지막 날이다 */
export type TNativeEventWhen = { isAllDay: false; startAt: number; endAt: number } | { isAllDay: true; startsOn: string; endsOn: string };

/** 휴대폰 캘린더의 일정. id는 `<일정의 id>:<회차가 시작하는 때>` 꼴이라 반복하는 일정은 회차마다 다르고 앞부분만 같다. startAt과 endAt은 밀리초 epoch고, 종일 일정의 endsOn은 마지막 날이다. memo와 url은 calendarDetails가 있는 앱만 준다 */
export type INativeCalendarEvent = { id: string; calendarId: string; uid: string; title: string; location: string; memo?: string; url?: string; isEditable?: boolean; isRepeating?: boolean } & TNativeEventWhen;

export type TRepeat = "daily" | "weekly" | "monthly" | "yearly";

export const nativeApp = {
  /** 앱 아이콘의 숫자. 0이면 지운다 */
  setBadge: (count: number) => send({ type: "setBadge", count }),
  /** 기기 안에서 예약하는 알림. 같은 id로 다시 부르면 바꾼다. repeats를 주면 at의 시각에 맞춰 되풀이한다 */
  scheduleLocal: (options: { id: string; at: Date; title: string; body?: string; path?: string; repeats?: TRepeat; thread?: string }) =>
    send({ type: "scheduleLocal", ...options, at: options.at.getTime() }),
  cancelLocal: (ids: string[] | "all") => send(ids === "all" ? { type: "cancelLocal", all: true } : { type: "cancelLocal", ids }),
  listLocal: () => send<string[]>({ type: "listLocal" }),
  /** 앱이 Google에 등록한 기기 정보를 지운다. Android 앱만 받는다 */
  unregisterPush: () => send({ type: "pushUnregister" }),
  /** 알림을 거절한 사람을 설정 화면으로 보낸다 */
  openSettings: (target: "app" | "notifications" = "notifications") => send({ type: "openSettings", target }),
  /** 사용자가 실제로 보냈으면 true */
  share: (content: { text?: string; url?: string; imageUrl?: string }) => send<boolean>({ type: "share", ...content }),
  /** 사진 보관함에 저장한다. 권한을 거절하면 "denied"로 reject된다 */
  saveImage: (url: string) => send({ type: "saveImage", url }),
  copy: (text: string) => send({ type: "copy", text }),
  /** 앱을 떠나지 않고 Safari 화면으로 연다 */
  openInApp: (url: string) => send({ type: "openInApp", url }),
  /** 앱 밖에서 연다. webcal 주소는 canOpenWebcal이 true인 앱만 받는다 */
  openExternal: (url: string) => send({ type: "openExternal", url }),
  /** iOS가 횟수를 제한해서 불러도 창이 안 뜰 수 있다 */
  requestReview: () => send({ type: "requestReview" }),
  /** colors는 앱이 직접 칠하는 곳(웹이 그려지기 전의 바탕, 탭바 배지, 화면 경계선)의 색이다. 앱이 저장해 두고 다음 실행부터 쓴다 */
  setTheme: (theme: "system" | "light" | "dark", colors?: Record<"paper" | "thread" | "line", { light: string; dark: string }>) =>
    send({ type: "setTheme", theme, colors }),
  /** 앱 안에서 열 외부 도메인(하위 도메인 포함). 카카오 도메인은 앱에 이미 들어 있고, 부를 때마다 목록을 통째로 바꾼다 */
  setInAppHosts: (hosts: string[]) => send({ type: "setInAppHosts", hosts }),
  /**
   * 탭바까지 앱 창 전체를 durationMs 동안 흔들고 진동을 울린다. frames는 창이 고르게 지나갈 자리([x, y] pt), beatMs는 진동 간격, intensity는 진동 세기(0~1)다.
   * 이 값들을 모르는 예전 앱은 amplitude(pt) 폭으로 제 모양대로 흔든다
   */
  shake: (durationMs: number, amplitude: number, pattern: { frames?: [number, number][]; beatMs?: number; intensity?: number } = {}) =>
    send({ type: "shake", durationMs, amplitude, ...pattern }),
  /** 홈 화면 위젯에 넘겨 둔 것. assetsKey는 앱이 가진 그림의 key이고 없으면 빈 문자열이다 */
  widgetState: () => send<{ hasToken: boolean; assetsKey: string }>({ type: "widgetState" }),
  /** 위젯이 서버를 부를 때 쓸 토큰. 앞의 토큰과 다르면 앱이 그림을 지우고, null이면 넘겨 둔 것을 모두 지운다 */
  setWidgetSession: (token: string | null) => send({ type: "widgetSession", token }),
  /** 위젯에 그릴 그림. images는 이름(영문 소문자, 숫자, 하이픈)과 PNG data URL의 짝이고, 부를 때마다 통째로 바꾼다 */
  setWidgetAssets: (key: string, images: Record<string, string>) => send({ type: "widgetAssets", key, images }),
  /** 캘린더 위젯에 겹쳐 보일 휴대폰 캘린더. 위젯이 일정을 직접 읽어서 id만 넘긴다 */
  setWidgetCalendars: (ids: string[]) => send({ type: "widgetCalendars", ids }),
  /** 캘린더 위젯의 일정 이름에 곱할 배율. 1이 위젯의 원래 크기다 */
  setWidgetLabelScale: (scale: number) => send({ type: "widgetLabelScale", scale }),
  /** 캘린더 위젯의 한 주를 시작하는 요일. 0이 일요일, 1이 월요일이다 */
  setWidgetWeekStart: (start: 0 | 1) => send({ type: "widgetWeekStart", start }),
  /** 지도 화면의 네이티브 카카오 지도. action마다 받는 값은 components/NativeMapLayer.tsx가 보내는 것을 본다 */
  map: (message: { action: string; [key: string]: unknown }) => send({ type: "map", ...message }),
  /** 휴대폰 캘린더. 권한 창은 띄우지 않는다. 모르는 앱과 브라우저에서는 undefined다 */
  phoneCalendarStatus: () => send<TPhoneCalendarStatus>({ type: "calendar", action: "status" }),
  /** 아직 묻지 않았으면 권한 창을 띄우고, 답한 뒤의 상태를 준다 */
  requestPhoneCalendar: () => send<TPhoneCalendarStatus>({ type: "calendar", action: "request" }),
  listPhoneCalendars: () => send<IPhoneCalendar[]>({ type: "calendar", action: "list" }),
  /** from과 to(YYYY-MM-DD)를 모두 포함한다. 앞뒤로 하루쯤 넘치는 일정도 섞여 온다 */
  listPhoneEvents: (from: string, to: string, calendarIds: string[]) =>
    send<INativeCalendarEvent[]>({ type: "calendar", action: "events", from, to, calendarIds }),
  /** isWritable인 캘린더에만 추가한다 */
  createPhoneEvent: (event: { calendarId: string; title: string; location: string; memo: string; url?: string } & TNativeEventWhen) => send({ type: "calendar", action: "create", ...event }),
  /** 보낸 값만 바꾼다. 반복하는 일정은 span이 this면 그 회차만, future면 그 회차부터 모두 바꾼다 */
  updatePhoneEvent: (event: { id: string; span: "this" | "future"; title?: string; location?: string; memo?: string; url?: string } & Partial<TNativeEventWhen>) =>
    send({ type: "calendar", action: "update", ...event }),
  /** calendarDelete가 있는 앱만 받는다. span은 updatePhoneEvent와 같고, 이미 없는 일정이면 "gone"이다 */
  deletePhoneEvent: (event: { id: string; span: "this" | "future" }) => send<"deleted" | "gone">({ type: "calendar", action: "delete", ...event }),
};

/** 캘린더 구독 주소(webcal)를 캘린더 앱에 넘길 수 있는지. 브라우저는 주소를 바로 열고, 앱은 openExternal이 webcal을 받는 버전부터 된다 */
export const canOpenWebcal = async () => !HAS_NATIVE_BRIDGE || (await supports("openExternalWebcal"));

/** 캘린더 앱이 구독 창을 띄운다. canOpenWebcal이 true일 때만 부른다 */
export const openWebcal = async (url: string) => {
  if (HAS_NATIVE_BRIDGE) await nativeApp.openExternal(url);
  else window.location.href = url;
};

/** 앱 웹뷰는 클립보드 API가 막힐 때가 있어서 앱이면 앱의 복사를 쓴다. copy를 모르는 예전 앱과 브라우저는 클립보드 API를 쓴다 */
export const copyText = async (text: string) => {
  if (await supports("copy")) {
    await callNative({ type: "copy", text });
    return;
  }
  await navigator.clipboard.writeText(text);
};

/**
 * 앱이 보내는 이벤트. 이벤트가 없는 예전 앱에서는 아무 일도 일어나지 않는다.
 * - push: 앱을 보고 있을 때 푸시가 왔다. payload는 푸시의 userInfo(aps, path 등)다
 * - pushOpened: 사용자가 알림을 눌렀다. path가 있으면 앱이 그 화면도 연다
 * - map: 네이티브 지도가 준비됐거나(event: ready) 못 떴거나(error, message) 마커를 눌렀거나(tap, id) 빈 곳을 눌렀다(press, kind)
 * - location: 기기 위치나(update, lat, lng, accuracy) 바라보는 방향이 바뀌었거나(heading, heading) 위치 권한이 바뀌었다(status, status). Android는 기기의 위치 기능이 꺼져 있으면 status를 failed로 보낸다
 * - calendar: 휴대폰 캘린더의 일정이 바뀌었다(event: changed)
 */
export type TNativeEvent = "push" | "pushOpened" | "map" | "location" | "calendar";

export const onNativeEvent = (type: TNativeEvent, listener: (payload: Record<string, unknown>) => void) => onNative(type, listener);
