import { request } from "@/shared/api/client";
import type { IMark, IRichText } from "./richText";

export interface IComment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  /** 고친 적이 없으면 null */
  editedAt: string | null;
  /** 음성 댓글이면 있고 body는 비어 있다. 음성 댓글은 고칠 수 없다. wave는 재생 줄에 그릴 파형이고 voice.ts의 decodeWave로 푼다 */
  voice: { url: string; durationMs: number; wave?: string } | null;
  /** 댓글 쓴 사람의 상대가 하트를 눌렀는지. 내 댓글에는 누를 수 없다 */
  liked: boolean;
}

export interface IPhoto {
  id: string;
  /** 긴 변 1600px */
  url: string;
  /** 긴 변 480px */
  thumbUrl: string;
  width: number;
  height: number;
}

export interface IEntry {
  id: string;
  authorId: string;
  day: string;
  body: string;
  /** 본문 구간에 건 서식 */
  marks: IMark[];
  late: boolean;
  createdAt: string;
  updatedAt: string;
  editable: boolean;
  comments: IComment[];
  photos: IPhoto[];
  /** 두 사람이 누른 하트를 더한 수 */
  likes: number;
  /** 그중 내가 누른 수 */
  myLikes: number;
  /** 글을 그날 처음 남겨서 새로 받은 실타래. 저장 응답에만 있다 */
  pointsEarned?: number;
  /** 기념일 피버타임으로 실타래를 더 받았으면 그 기념일 이름(예: 300일) */
  feverTitle?: string;
  /** 글을 남기면서 지운 그날 임시저장. 저장 응답에만 있다. 다른 기기에서 저장한 글이면 따로 둔다 */
  replacedDraft?: IEntryDraft;
}

/** 날짜마다 하나씩 정해 둔 오늘의 질문. body의 {상대} 자리는 fillQuestion으로 채워서 보여 준다 */
export interface IDailyQuestion {
  day: string;
  body: string;
}

/** 오늘의 질문에 남긴 답. 끄적끄적 글과 따로이고 한 사람이 하나만 남긴다. 여러 번 답할 수 있던 때 남긴 답은 여러 개 온다 */
export interface IDailyAnswer {
  id: string;
  authorId: string;
  day: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  /** 내 답이고 남긴 날 안일 때만 고칠 수 있다 */
  editable: boolean;
  /** 답한 사람의 상대가 하트를 눌렀는지. 내 답에는 누를 수 없다. 예전 서버면 없다 */
  liked?: boolean;
}

export interface IEntryDraft {
  body: string;
  marks: IMark[];
  savedAt: string;
  /** 임시저장하면서 덮어쓴 글. 저장 응답에만 있다 */
  replaced?: IEntryDraft;
}

export interface IDay {
  day: string;
  mine: IEntry | null;
  partner: IEntry | null;
  /** 남기기 전에 임시저장한 내 글. 상대에게는 오지 않는다 */
  myDraft: IEntryDraft | null;
  /** 글에 붙이려고 미리 올려 둔 내 사진. 예전 서버면 없다 */
  myDraftPhotos?: IPhoto[];
  /** 그날 오늘의 질문. 질문이 없는 날이면 null이고 예전 서버면 없다 */
  question?: IDailyQuestion | null;
  /** 두 사람이 그날 질문에 남긴 답. 먼저 남긴 것부터 온다. 예전 서버면 없다 */
  answers?: IDailyAnswer[];
}

export interface ICalendarDay {
  day: string;
  mine: boolean;
  partner: boolean;
  /** 그날 오늘의 질문에 답했는지. 글과 따로라서 답만 남긴 날은 mine, partner가 false다. 예전 서버면 없다 */
  mineAnswered?: boolean;
  partnerAnswered?: boolean;
}

export const getCalendar = (month: string) =>
  request<{ days: ICalendarDay[] }>(`/api/calendar?month=${month}`).then(({ days }) => days);

export const getDay = (day: string) => request<IDay>(`/api/days/${day}`);

/**
 * 새로 쓰면 create와 화면이 아는 오늘을, 고치면 읽어 둔 글의 updatedAt을 준다.
 * 그 사이 다른 기기에서 쓰거나 고쳤으면 서버가 409로 막아서 모르고 덮어쓰지 않는다.
 * 화면을 켜 둔 채 자정이 지나 clientToday가 서버의 오늘과 다르면 412로 막는다
 */
/** 글과 함께 바꿀 사진. 고치면서 뺀 사진과, 미리 올려 둔 사진 가운데 글에 붙일 사진, 그리고 글에 남을 모든 사진의 차례다 */
export interface IEntryPhotoChange {
  removePhotoIds: string[];
  draftPhotoIds: string[];
  photoOrder: string[];
}

export const saveEntry = (
  day: string,
  text: IRichText,
  base: { create: true; clientToday: string } | { baseUpdatedAt: string },
  photos: IEntryPhotoChange,
) => request<IEntry>(`/api/days/${day}`, { method: "PUT", body: JSON.stringify({ ...text, ...base, ...photos }) });

/** 댓글과 사진도 같이 지워진다 */
export const deleteEntry = (day: string) => request<void>(`/api/days/${day}`, { method: "DELETE" });

/** 질문이 있는 날이면 지난 날에도 이용권 없이 답한다. 이미 답한 질문이면 서버가 409로 막는다 */
export const addAnswer = (day: string, body: string) =>
  request<IDailyAnswer>(`/api/days/${day}/answers`, { method: "POST", body: JSON.stringify({ body }) });

export const updateAnswer = (id: string, body: string) => request<IDailyAnswer>(`/api/answers/${id}`, { method: "PUT", body: JSON.stringify({ body }) });

export const deleteAnswer = (id: string) => request<void>(`/api/answers/${id}`, { method: "DELETE" });

export const setAnswerLike = (id: string, liked: boolean, keepalive = false) =>
  request<{ liked: boolean }>(`/api/answers/${id}/like`, { method: liked ? "PUT" : "DELETE", keepalive });

export const saveEntryDraft = (day: string, text: IRichText) =>
  request<IEntryDraft>(`/api/days/${day}/draft`, { method: "PUT", body: JSON.stringify(text) });

export const deleteEntryDraft = (day: string) => request<void>(`/api/days/${day}/draft`, { method: "DELETE" });

/** 글을 남기기 전에 사진을 미리 올려 둔다. 원본을 그대로 보내면 서버가 줄여서 저장한다. 글을 남길 때 saveEntry에 id를 보내야 글에 붙는다 */
export const uploadDraftPhoto = (day: string, file: File) =>
  request<IPhoto>(`/api/days/${day}/draft/photos`, {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });

export const deleteDraftPhoto = (day: string, photoId: string) => request<void>(`/api/days/${day}/draft/photos/${photoId}`, { method: "DELETE" });

/** 연타를 모아 보낸다. 화면을 떠나는 중에도 요청이 끝나게 keepalive를 켤 수 있다 */
export const addLikes = (entryId: string, count: number, keepalive = false) =>
  request<{ likes: number; myLikes: number }>(`/api/entries/${entryId}/likes`, { method: "POST", body: JSON.stringify({ count }), keepalive });

export const addComment = (entryId: string, body: string) =>
  request<IComment>(`/api/entries/${entryId}/comments`, { method: "POST", body: JSON.stringify({ body }) });

export const addVoiceComment = (entryId: string, blob: Blob, durationMs: number, wave?: string) =>
  request<IComment>(`/api/entries/${entryId}/comments/voice?${new URLSearchParams({ ms: String(Math.round(durationMs)), ...(wave && { wave }) })}`, {
    method: "POST",
    body: blob,
    headers: { "Content-Type": blob.type || "application/octet-stream" },
  });

/** 내 댓글만 고칠 수 있다 */
export const updateComment = (id: string, body: string) =>
  request<IComment>(`/api/comments/${id}`, { method: "PUT", body: JSON.stringify({ body }) });

/** 내 댓글만 지울 수 있다 */
export const deleteComment = (id: string) => request<void>(`/api/comments/${id}`, { method: "DELETE" });

export const setCommentLike = (id: string, liked: boolean, keepalive = false) =>
  request<{ liked: boolean }>(`/api/comments/${id}/like`, { method: liked ? "PUT" : "DELETE", keepalive });
