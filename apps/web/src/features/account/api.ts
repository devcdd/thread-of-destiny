import type { IUser, ILocation, IMe, IPlace, TPushKind } from "@/shared/api/types";
import { saveSession, request } from "@/shared/api/client";

/** 두 사람 중 누구나 사귄 날을 고친다 */
export const updateStartedOn = (startedOn: string) =>
  request<void>("/api/couple/started-on", { method: "PUT", body: JSON.stringify({ startedOn }) });

/** 나와 상대 중 누구의 생일이든 고친다. birthday를 빈 문자열로 보내면 지운다 */
export const updateBirthday = (userId: string, birthday: string) =>
  request<void>("/api/couple/birthday", { method: "PUT", body: JSON.stringify({ userId, birthday }) });

/** 연결 끊기를 신청한다. 상대가 동의하면 바로, 동의하지 않아도 30일 뒤에 끊긴다 */
export const requestUnlink = () => request<void>("/api/couple/unlink", { method: "POST" });

/** 내가 신청한 연결 끊기를 취소한다 */
export const cancelUnlink = () => request<void>("/api/couple/unlink", { method: "DELETE" });

/** 상대가 신청한 연결 끊기에 동의해서 바로 끊는다 */
export const agreeUnlink = () => request<void>("/api/couple/unlink/agree", { method: "POST" });

/** 탈퇴 신청을 되돌린다 */
export const restoreAccount = () => request<IUser>("/api/me/restore", { method: "POST" });

/** 탈퇴 신청. 바로 지우지 않고 30일 뒤에 지워지며, 이 기기는 로그아웃한다 */
export const deleteAccount = async () => {
  await request<void>("/api/me", { method: "DELETE" });
  saveSession(undefined);
};

export const getMe = () => request<IMe>("/api/me");

const locationPath = (endsTrips: boolean) => `/api/me/location${endsTrips ? "?endsTrips=true" : ""}`;

/** 가는 중인 찾아가기가 끝나게 되면 무엇이 끝나는지 적은 409로 막힌다. endsTrips를 주면 끝내고 바꾼다 */
export const setMyLocation = (place: IPlace, endsTrips: boolean) =>
  request<ILocation>(locationPath(endsTrips), { method: "PUT", body: JSON.stringify(place) });

/** setMyLocation처럼 가는 중인 찾아가기가 있으면 409로 막힌다 */
export const clearMyLocation = (endsTrips: boolean) => request<void>(locationPath(endsTrips), { method: "DELETE" });

/** 받지 않을 알림 종류를 통째로 바꾼다 */
export const setPushMuted = (muted: TPushKind[]) =>
  request<{ muted: TPushKind[] }>("/api/me/push-muted", { method: "PUT", body: JSON.stringify({ muted }) });

/** 살금살금 모드를 켜거나 끈다 */
export const setQuietMode = (on: boolean) => request<{ on: boolean }>("/api/me/quiet-mode", { method: "PUT", body: JSON.stringify({ on }) });

/** 밤에는 조용히 받기를 켜거나 끈다 */
export const setNightQuiet = (on: boolean) => request<{ on: boolean }>("/api/me/night-quiet", { method: "PUT", body: JSON.stringify({ on }) });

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
