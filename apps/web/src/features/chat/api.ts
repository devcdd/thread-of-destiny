import { request } from "@/shared/api/client";
import type { TChatEffect } from "./effects/chatEffects";

/** 서버의 messageMaxRunes와 맞춘다 */
export const CHAT_MAX_LENGTH = 1000;

export interface IChatMessage {
  id: string;
  /** 보낸 차례. 이 차례로 늘어놓는다 */
  seq: number;
  /** 마지막으로 바뀐 번호. 같은 메시지가 두 번 오면 큰 쪽이 새것이다 */
  rev: number;
  authorId: string;
  /** question은 정하자 질문 카드, game은 밸런스게임 카드다 */
  kind: "text" | "question" | "game";
  body: string;
  /** 질문을 지웠으면 null이다 */
  questionId: string | null;
  gameId: string | null;
  /** 받은 사람 화면에도 한 번 뜨는 효과 */
  effect: TChatEffect | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

export interface IChatPage {
  /** 어느 커플의 채팅인지. 달라지면 받아 둔 것을 버린다 */
  room: string;
  /** 다음에 since로 보낼 번호 */
  rev: number;
  messages: IChatMessage[];
  hasMore: boolean;
  partnerReadSeq: number;
  myReadSeq: number;
}

export interface IChatInput {
  /** 화면이 만든 id. 같은 id로 다시 보내면 서버가 한 번만 남긴다 */
  id: string;
  body?: string;
  gameId?: string;
  effect?: TChatEffect;
}

export const getLatestChat = () => request<IChatPage>("/api/chat/messages");

/** rev 뒤에 새로 오거나 수정하거나 지운 메시지 */
export const getChatChanges = (rev: number) => request<IChatPage>(`/api/chat/messages?since=${rev}`);

export const getOlderChat = (seq: number) => request<IChatPage>(`/api/chat/messages?before=${seq}`);

export const sendChat = (input: IChatInput) => request<IChatMessage>("/api/chat/messages", { method: "POST", body: JSON.stringify(input) });

export const updateChat = (id: string, body: string) => request<IChatMessage>(`/api/chat/messages/${id}`, { method: "PUT", body: JSON.stringify({ body }) });

export const deleteChat = (id: string) => request<IChatMessage>(`/api/chat/messages/${id}`, { method: "DELETE" });

export const readChat = (seq: number) => request<void>("/api/chat/read", { method: "POST", body: JSON.stringify({ seq }) });
