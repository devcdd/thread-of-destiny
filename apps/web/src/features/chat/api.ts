import type { IPhoto } from "@/features/diary/api";
import type { IRecording } from "@/features/diary/voice";
import { request } from "@/shared/api/client";
import type { TChatEffect } from "./effects/chatEffects";

/** 서버의 messageMaxRunes와 맞춘다 */
export const CHAT_MAX_LENGTH = 1000;

/** 답장 위에 보여 줄 원래 메시지. 아직 받지 않은 지난 대화일 수 있어서 서버가 앞부분을 같이 준다 */
export interface IReplyTo {
  id: string;
  authorId: string;
  kind: IChatMessage["kind"];
  body: string;
  isDeleted: boolean;
  /** 사진이면 썸네일 주소 */
  thumbUrl: string | null;
}

export interface IChatMessage {
  id: string;
  /** 보낸 차례. 이 차례로 늘어놓는다 */
  seq: number;
  /** 마지막으로 바뀐 번호. 같은 메시지가 두 번 오면 큰 쪽이 새것이다 */
  rev: number;
  authorId: string;
  /** question은 정하자 질문 카드, game은 밸런스게임 카드, gift는 선물했다는 카드다. notice는 공지사항이고 내린 것이면 body가 비어 있다 */
  kind: "text" | "question" | "game" | "gift" | "notice" | "photo" | "voice";
  /** 글과 공지사항. 선물이면 붙인 한마디다 */
  body: string;
  /** 질문 카드면 그 질문이고, 글과 사진, 음성 메시지면 붙여 보낸 질문이다. 질문을 지웠으면 null이다 */
  questionId: string | null;
  gameId: string | null;
  /** 받은 사람 화면에도 한 번 뜨는 효과 */
  effect: TChatEffect | null;
  /** 이미 있는 질문을 다시 공유한 카드인지. 이 카드는 보낸 사람이 지울 수 있다 */
  isShared: boolean;
  /** 선물 종류나 연인 키우기 상품 id(hat:catears) */
  giftItems: string[] | null;
  photo: IPhoto | null;
  voice: { url: string; durationMs: number; wave?: string } | null;
  replyTo: IReplyTo | null;
  /** 상대가 하트를 눌렀는지. 내 메시지에는 누를 수 없다 */
  liked: boolean;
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
  /** 마지막 공지. 내렸으면 body가 비어 있고, 올린 적이 없으면 null이다 */
  notice: IChatMessage | null;
}

export interface IChatInput {
  /** 화면이 만든 id. 같은 id로 다시 보내면 서버가 한 번만 남긴다 */
  id: string;
  body?: string;
  gameId?: string;
  /** 다시 공유할 정하자 질문. 글이나 사진, 음성 메시지와 같이 보내면 그 메시지에 붙인다 */
  questionId?: string;
  photo?: File;
  voice?: IRecording;
  effect?: TChatEffect;
  /** 답장할 메시지 */
  replyToId?: string;
}

export const getLatestChat = () => request<IChatPage>("/api/chat/messages");

/** rev 뒤에 새로 오거나 수정하거나 지운 메시지 */
export const getChatChanges = (rev: number) => request<IChatPage>(`/api/chat/messages?since=${rev}`);

/** throughId를 주면 그 메시지가 나올 때까지 이어서 받는다 */
export const getOlderChat = (seq: number, throughId?: string) =>
  request<IChatPage>(`/api/chat/messages?${new URLSearchParams({ before: String(seq), ...(throughId && { through: throughId }) })}`);

export const sendChat = ({ photo, voice, ...input }: IChatInput) => {
  const path = `/api/chat/messages/${input.id}`;
  const attached: Record<string, string> = { ...(input.questionId && { question: input.questionId }), ...(input.replyToId && { replyTo: input.replyToId }) };
  if (photo) return request<IChatMessage>(`${path}/photo?${new URLSearchParams(attached)}`, { method: "POST", headers: { "Content-Type": photo.type || "application/octet-stream" }, body: photo });
  if (voice) {
    const query = new URLSearchParams({ ms: String(Math.round(voice.durationMs)), ...(voice.wave && { wave: voice.wave }), ...attached });
    return request<IChatMessage>(`${path}/voice?${query}`, { method: "POST", headers: { "Content-Type": voice.blob.type || "application/octet-stream" }, body: voice.blob });
  }
  return request<IChatMessage>("/api/chat/messages", { method: "POST", body: JSON.stringify(input) });
};

export const updateChat = (id: string, body: string) => request<IChatMessage>(`/api/chat/messages/${id}`, { method: "PUT", body: JSON.stringify({ body }) });

export const deleteChat = (id: string) => request<IChatMessage>(`/api/chat/messages/${id}`, { method: "DELETE" });

export const setChatLike = (id: string, liked: boolean) => request<IChatMessage>(`/api/chat/messages/${id}/like`, { method: liked ? "PUT" : "DELETE" });

export const readChat = (seq: number) => request<void>("/api/chat/read", { method: "POST", body: JSON.stringify({ seq }) });

/** 공지사항을 올리고 수정하고 내린 기록. 최근 것부터 모두 온다 */
export const getNotices = () => request<IChatMessage[]>("/api/chat/notices");

export interface INoticeInput {
  id: string;
  /** 비어 있으면 공지를 내린다 */
  body: string;
  /** 화면이 보고 있던 마지막 공지. 그 사이 상대가 바꿨으면 덮어쓰지 않고 409가 온다 */
  baseId: string | undefined;
}

export const postNotice = (input: INoticeInput) => request<IChatMessage>("/api/chat/notices", { method: "POST", body: JSON.stringify(input) });

export interface IChatHit extends IChatMessage {
  /** 질문 카드면 질문 글이다 */
  questionTitle: string;
}

/** 최근 것부터 온다 */
export const searchChat = (q: string, before?: number) =>
  request<{ hits: IChatHit[]; hasMore: boolean }>(`/api/chat/search?${new URLSearchParams({ q, ...(before !== undefined && { before: String(before) }) })}`);
