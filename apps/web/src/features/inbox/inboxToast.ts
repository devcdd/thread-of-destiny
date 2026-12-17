import type { IInboxItem } from "./api";
import type { TPushKind } from "@/shared/api/types";
import type { IAppInfo } from "@/shared/lib/nativeApp";
import { navigate } from "@/app/router";

// 오래 자리를 비웠다 돌아왔을 때 몇 시간 전 소식을 지금 온 것처럼 알리지 않는다. PokeWatcher와 같은 기준이다.
const FRESH_MS = 10 * 60_000;

// 선물과 운영자 지급은 GiftWatcher가 팝업으로 열어 줘서 토스트를 겹쳐 띄우지 않는다.
const POPUP_KINDS: ReadonlySet<TPushKind> = new Set(["gift", "grant"]);

// provisional은 알림 센터에만 조용히 쌓여서 앱을 보는 동안 배너가 뜨지 않는다.
const BANNER_PERMISSIONS: ReadonlySet<IAppInfo["pushPermission"]> = new Set(["authorized", "ephemeral"]);

interface IToastContext {
  /** 브라우저에서는 undefined */
  pushPermission: IAppInfo["pushPermission"] | undefined;
  /** 앱을 보는 동안 원격 푸시를 알림 센터에만 남기는 앱인지(appInfo capabilities의 quietPush). 그런 앱에서는 배너가 뜨지 않는다 */
  quietPush: boolean;
  /** 설정에서 끈 알림 종류 */
  muted: readonly TPushKind[];
}

/** 머리줄 찌르기는 PokeWatcher가 토스트로 알려 준다. 질문에 답하라고 찌른 것은 같은 poke여도 질문 화면으로 간다 */
const isPartnerPoke = (item: IInboxItem) => item.kind === "poke" && item.path === "/";

/** 앱을 보는 동안 이 소식이 푸시 배너로 뜨는지. PushNotifications.swift의 willPresent와 맞춘다 */
const showsBanner = (item: IInboxItem, { pushPermission, quietPush, muted }: IToastContext) =>
  !quietPush && pushPermission !== undefined && BANNER_PERMISSIONS.has(pushPermission) && !muted.includes(item.kind) && !isPartnerPoke(item);

/**
 * 지난번 목록에 없던 소식 중에서 토스트로 알릴 것을 최근 것부터 고른다.
 * 알림을 끈 종류는 찌르기처럼 토스트도 띄우지 않고, 배너나 팝업이 뜨는 것은 겹치지 않게 뺀다
 */
export const itemsToToast = (items: readonly IInboxItem[], known: ReadonlySet<string>, now: number, context: IToastContext) =>
  items.filter(
    item =>
      !known.has(item.id) &&
      item.unread &&
      now - Date.parse(item.createdAt) < FRESH_MS &&
      !POPUP_KINDS.has(item.kind) &&
      !isPartnerPoke(item) &&
      !context.muted.includes(item.kind) &&
      !showsBanner(item, context),
  );

/** 제목이 이름만이거나 무엇에 대한 것인지만 담을 때가 많아서 본문을 이어 붙인다 */
export const inboxToastMessage = (item: IInboxItem) => (item.title ? `${item.title}: ${item.body}` : item.body);

/** 모아보기의 줄이나 그 토스트를 눌렀을 때. 찌른 알림은 갈 화면이 없어서 바로 되찌를 수 있게 찌르기 팝업을 연다 */
export const openInboxItem = (item: IInboxItem, openPoke: () => void) => {
  if (item.kind === "poke") openPoke();
  else navigate(item.path);
};
