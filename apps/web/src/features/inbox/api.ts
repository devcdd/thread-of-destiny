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

/** 토스트를 눌러 연 소식 하나만 읽은 것으로 둔다 */
export const readInboxItem = (id: string) => request<void>(`/api/inbox/${id}/read`, { method: "POST" });

export const deleteInboxItem = (id: string) => request<void>(`/api/inbox/${id}`, { method: "DELETE" });

/** 보고 있던 소식을 한꺼번에 지운다. 그 사이 새로 온 소식은 남게 지울 것을 보낸다 */
export const clearInbox = (ids: string[]) => request<void>("/api/inbox/clear", { method: "POST", body: JSON.stringify({ ids }) });

/** 방금 지운 소식을 되돌린다. 지운 지 1분이 지난 것은 빼고 되돌리고, 모두 지났으면 404 */
export const restoreInboxItems = (ids: string[]) => request<void>("/api/inbox/restore", { method: "POST", body: JSON.stringify({ ids }) });
