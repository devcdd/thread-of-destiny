import type { TPushKind } from "@/shared/api/types";
import { request } from "@/shared/api/client";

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

/** 방금 지운 소식을 되돌린다. 지운 지 1분이 지났으면 404 */
export const restoreInboxItem = (id: string) => request<void>(`/api/inbox/${id}/restore`, { method: "POST" });
