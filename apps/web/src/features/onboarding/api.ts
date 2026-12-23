import type { IUser } from "@/shared/api/types";
import { request } from "@/shared/api/client";

/** replaced는 초대한 사람이 새 링크를 만들어서 못 쓰게 된 초대다 */
export type TInviteStatus = "valid" | "expired" | "used" | "replaced";

/** 로그인 없이 여는 초대 조회의 초대한 사람. 공개 응답이라 id 같은 정보는 빠져 있다 */
export interface IInviter {
  nickname: string;
  avatarUrl: string | null;
  color: string | null;
}

/** 쓸 수 없는 초대는 status와 linked만 온다. linked는 로그인한 내가 초대한 사람과 이미 이어져 있거나, 이어진 내가 만든 초대라는 뜻이다 */
export type TPublicInvite = { linked?: boolean } & (
  | { status: "valid"; code: string; inviter: IInviter; expiresAt: string; startedOn?: string; mine?: boolean }
  | { status: Exclude<TInviteStatus, "valid"> }
);

export interface IInvite {
  code: string;
  inviter: IUser;
  expiresAt: string;
  status: TInviteStatus;
  /** 초대한 사람이 고른 사귄 날. 예전 초대는 없다 */
  startedOn?: string;
}

/** 전에 만든 쓰지 않은 초대는 못 쓰게 된다 */
export const createInvite = (startedOn: string) =>
  request<IInvite>("/api/invites", { method: "POST", body: JSON.stringify({ startedOn }) });

/** 내가 마지막으로 만든 쓰지 않은 초대. 만료됐을 수 있고, 없으면 null이다 */
export const getMyInvite = () => request<{ invite: IInvite | null }>("/api/invites/mine").then(({ invite }) => invite);

/** 로그인 없이도 부른다. 로그인했으면 서버가 내가 만든 초대인지(mine), 이미 이어진 상대의 초대인지(linked) 알려 준다 */
export const getInvite = (code: string) => request<TPublicInvite>(`/api/invites/${encodeURIComponent(code)}`);

export const acceptInvite = (code: string) =>
  request<void>(`/api/invites/${encodeURIComponent(code)}/accept`, { method: "POST" });

/** 이어진 뒤 처음 여는 화면을 봤다고 남긴다 */
export const seeLink = () => request<void>("/api/couple/link/seen", { method: "POST" });
