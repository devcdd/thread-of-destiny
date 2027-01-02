import type { IInboxItem } from "./api";
import type { TPushKind } from "@/shared/api/types";
import type { IAppInfo } from "@/shared/lib/nativeApp";
import { koreanClock } from "@/shared/lib/dates";
import { navigate } from "@/app/router";

// 오래 자리를 비웠다 돌아왔을 때 몇 시간 전 소식을 지금 온 것처럼 알리지 않는다. PokeWatcher와 같은 기준이다.
const FRESH_MS = 10 * 60_000;

// 선물과 운영자 지급은 GiftWatcher가 팝업으로 열어 줘서 토스트를 겹쳐 띄우지 않는다.
const POPUP_KINDS: ReadonlySet<TPushKind> = new Set(["gift", "grant"]);

// 서버가 푸시 없이 받은 소식에만 남기는 종류. 앱을 보고 있어도 배너가 뜨지 않는다.
const INBOX_ONLY_KINDS: ReadonlySet<TPushKind> = new Set(["thanks"]);

// provisional은 알림 센터에만 조용히 쌓여서 앱을 보는 동안 배너가 뜨지 않는다.
const BANNER_PERMISSIONS: ReadonlySet<IAppInfo["pushPermission"]> = new Set(["authorized", "ephemeral"]);

// 서버가 푸시에 present를 실어 앱을 보는 동안에도 배너로 띄우는 종류. 서버 core.PresentBanner를 쓰는 알림과 맞춘다.
const BANNER_KINDS: ReadonlySet<TPushKind> = new Set(["reminder"]);

// 푸시에 실린 present를 따르기 시작한 iOS 앱 버전과 빌드. capabilities에 따로 없어서 버전으로 가린다.
const PRESENT_PUSH_SINCE = { version: [1, 3, 4], build: 3 };

/** 푸시에 실린 present대로 보는 동안의 표시 방식을 바꾸는 앱인지. 브라우저와 그 전 앱은 false */
export const followsPushPresent = (app: Pick<IAppInfo, "platform" | "version" | "build"> | undefined) => {
  if (!app) return false;
  // Android 앱은 첫 버전부터 present를 따른다.
  if (app.platform === "android") return true;
  const version = app.version.split(".").map(Number);
  if (version.some(Number.isNaN)) return false;
  for (const [index, since] of PRESENT_PUSH_SINCE.version.entries()) {
    const part = version[index] ?? 0;
    if (part !== since) return part > since;
  }
  return Number(app.build) >= PRESENT_PUSH_SINCE.build;
};

interface IToastContext {
  /** 브라우저에서는 undefined */
  pushPermission: IAppInfo["pushPermission"] | undefined;
  /** 앱을 보는 동안 원격 푸시를 알림 센터에만 남기는 앱인지(appInfo capabilities의 quietPush). 그런 앱에서는 BANNER_KINDS만 배너로 뜬다 */
  quietPush: boolean;
  /** followsPushPresent의 값. quietPush인 앱이 BANNER_KINDS를 배너로 띄우는지 가린다 */
  presentPush: boolean;
  /** 설정에서 끈 알림 종류 */
  muted: readonly TPushKind[];
  /** 설정의 밤에는 조용히 받기 */
  nightQuiet: boolean;
}

/** 머리줄 찌르기는 PokeWatcher가 토스트로 알려 준다. 질문에 답하라고 찌른 것은 같은 poke여도 질문 화면으로 간다 */
export const isPartnerPoke = (item: IInboxItem) => item.kind === "poke" && item.path === "/";

/** 밤이라 서버가 푸시를 보내지 않은 소식인지. 서버 core의 heldAtNight와 맞춘다 */
const isHeldAtNight = (item: IInboxItem, now: number) => item.kind !== "reminder" && koreanClock(new Date(now)) < "08:00";

/** 설정에서 이 소식을 끄는 종류. 고맙다는 답은 따로 끄는 줄이 없어서 선물을 끄면 같이 끈다 */
const mutedKindOf = ({ kind }: IInboxItem): TPushKind => (kind === "thanks" ? "gift" : kind);

/** 앱을 보는 동안 이 소식이 푸시 배너로 뜨는지. PushNotifications.swift의 willPresent, PushNotifications.kt의 showInForeground와 맞춘다 */
const showsBanner = (item: IInboxItem, now: number, { pushPermission, quietPush, presentPush, muted, nightQuiet }: IToastContext) =>
  !INBOX_ONLY_KINDS.has(item.kind) &&
  (!quietPush || (presentPush && BANNER_KINDS.has(item.kind))) &&
  pushPermission !== undefined &&
  BANNER_PERMISSIONS.has(pushPermission) &&
  !muted.includes(item.kind) &&
  !(nightQuiet && isHeldAtNight(item, now)) &&
  !isPartnerPoke(item);

/** 지난번에 본 소식인지 가리는 열쇠. 잇달아 온 찌르기는 서버가 한 줄에 모아서 id는 그대로이고 받은 때만 바뀐다 */
export const inboxItemKey = (item: Pick<IInboxItem, "id" | "createdAt">) => `${item.id} ${item.createdAt}`;

/**
 * 지난번 목록에 없던 소식 중에서 토스트로 알릴 것을 최근 것부터 고른다.
 * 알림을 끈 종류는 찌르기처럼 토스트도 띄우지 않고, 배너나 팝업이 뜨는 것은 겹치지 않게 뺀다
 */
export const itemsToToast = (items: readonly IInboxItem[], known: ReadonlySet<string>, now: number, context: IToastContext) =>
  items.filter(
    item =>
      !known.has(inboxItemKey(item)) &&
      item.unread &&
      now - Date.parse(item.createdAt) < FRESH_MS &&
      !POPUP_KINDS.has(item.kind) &&
      !isPartnerPoke(item) &&
      !context.muted.includes(mutedKindOf(item)) &&
      !showsBanner(item, now, context),
  );

/** 제목이 이름만이거나 무엇에 대한 것인지만 담을 때가 많아서 본문을 이어 붙인다. "탈퇴를 신청했어요"처럼 문장으로 끝난 제목은 마침표로 잇는다 */
export const inboxToastMessage = (item: IInboxItem) => (item.title ? `${item.title}${item.title.endsWith("요") ? "." : ":"} ${item.body}` : item.body);

/** 모아보기의 줄이나 그 토스트를 눌렀을 때. 머리줄 찌르기는 갈 화면이 없어서 바로 되찌를 수 있게 찌르기 팝업을 열고, 나머지는 소식의 주소로 간다 */
export const openInboxItem = (item: IInboxItem, openPoke: () => void) => {
  if (isPartnerPoke(item)) openPoke();
  else navigate(item.path);
};
