import { request } from "@/shared/api/client";
import type { IPatchNote } from "@/features/patch-notes/api";
import type { TPremiumLevel } from "@/shared/api/types";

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
  /** 프리미엄 등급과 그 등급으로 바꾼 때. 프리미엄이 아니면 null이고 예전 서버는 보내지 않는다 */
  premiumLevel?: TPremiumLevel;
  premiumSince?: string | null;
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

/** null이면 프리미엄을 푼다 */
export const adminSetUserPremium = (userId: string, level: TPremiumLevel) =>
  request<void>(`/api/admin/users/${userId}/premium`, { method: "PUT", body: JSON.stringify({ level }) });

/** 커플의 두 사람에게 각각 amount장을 준다. 음수면 거둔다 */
export const grantCouplePasses = (coupleId: string, amount: number, reason: string) =>
  request<{ granted: number }>(`/api/admin/couples/${coupleId}/passes`, { method: "POST", body: JSON.stringify({ amount, reason }) });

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

export type TAdminActionKind = "passes" | "points" | "premium" | "withdraw" | "restore" | "purge" | "sign-out" | "unlink" | "patch-note-save" | "patch-note-delete" | "special-day-save" | "special-day-delete";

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

/** 내 채팅만 쓸 수 있는 API key. createdAt은 발급한 때고, 발급하지 않았으면 null이다 */
export const getAdminChatKey = () => request<{ createdAt: string | null }>("/api/admin/chat-key");

/** 앞서 발급한 key는 바로 못 쓰게 된다. key는 이 응답에서만 볼 수 있다 */
export const adminIssueChatKey = () => request<{ key: string }>("/api/admin/chat-key", { method: "POST" });

export const adminRevokeChatKey = () => request<void>("/api/admin/chat-key", { method: "DELETE" });
