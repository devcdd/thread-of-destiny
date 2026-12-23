import type { IMe } from "@/shared/api/types";
import type { IAppInfo } from "@/shared/lib/nativeApp";

/** 앱이 알림 권한을 물을 수 있고 아직 묻지 않았는지. Firebase 설정이 없는 Android 빌드는 권한을 정하지 않았어도 묻지 못한다 */
export const canAskPush = (info: Pick<IAppInfo, "pushPermission" | "capabilities"> | undefined) =>
  info?.pushPermission === "notDetermined" && info.capabilities.includes("pushRegister");

/**
 * 이어진 사람에게 알림 권한을 물을 때인지. 이어지자마자 물으면 왜 필요한지 몰라 거절하기 쉬워서 첫 글을 남긴 다음에 묻는다.
 * 글을 쓰지 않는 사람도 상대 소식을 받을 수 있게, 이어진 다음 날부터는 앱을 열 때 묻는다
 */
export const isTimeToAskPush = ({ couple, today }: Pick<IMe, "couple" | "today">) =>
  couple !== null && (couple.hasWritten === true || couple.linkedOn === undefined || couple.linkedOn < today);
