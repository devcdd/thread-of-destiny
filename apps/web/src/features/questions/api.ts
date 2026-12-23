import { request } from "@/shared/api/client";

/** 답하는 방법. choice는 고르기, text는 직접 쓰기다. 화면은 mode와 묶어 questionTypes.ts의 세 가지로 보여 준다 */
export type TQuestionKind = "choice" | "text";
/** 정하는 방식. each는 각자 답하기로 둘 다 답할 때까지 답을 가리고, together는 같이 정하기로 답이 바로 보인다 */
export type TQuestionMode = "each" | "together";

export interface IQuestionDecision {
  optionId: string;
  /** 고른 사람. 탈퇴했으면 null */
  by: string | null;
  at: string;
}

export interface IQuestionSummary {
  id: string;
  title: string;
  kind: TQuestionKind;
  mode: TQuestionMode;
  authorId: string;
  createdAt: string;
  /** 상대가 답한 뒤에 질문 글을 고친 때. 예전 서버는 보내지 않는다 */
  editedAt?: string | null;
  mineAnswered: boolean;
  partnerAnswered: boolean;
  /** false면 만든 사람은 묻기만 한 질문이라 만든 사람의 답을 기다리지 않는다. 예전 서버는 보내지 않는다 */
  authorAnswers?: boolean;
  /** 내가 답할 차례라 탭 배지에 세는 질문이다. 내가 만든 질문은 상대가 답한 뒤에야 true다. 예전 서버는 보내지 않는다 */
  awaitsMe?: boolean;
  /** 상대의 답이 남았다. 묻기만 한 상대는 기다리지 않는다. 예전 서버는 보내지 않는다 */
  awaitsPartner?: boolean;
  /** 상대가 나를 찔렀고 내가 아직 답하지 않았을 때만 있다 */
  pokedAt: string | null;
  /** 찔린 내가 이따 답하겠다고 한 때. 예전 서버는 보내지 않는다 */
  laterAt?: string | null;
  /** 내가 찌른 상대가 이따 답하겠다고 한 때. 있으면 답할 때까지 다시 찌를 수 없다. 예전 서버는 보내지 않는다 */
  partnerLaterAt?: string | null;
  messageCount: number;
  /** 고정한 질문은 목록 맨 위에 온다 */
  pinnedAt: string | null;
  /** 보관한 질문은 보관함에만 나온다. 보관하면 고정은 풀린다 */
  archivedAt: string | null;
  /** 고르기 질문에 둘 다 답했을 때만 있고, 같은 걸 골랐으면 true다. 예전 서버는 보내지 않는다 */
  matched?: boolean | null;
  /** 답이 갈린 뒤에 고른 결론. 아직 고르지 않았거나 둘이 같은 답을 골랐으면 null이다. 예전 서버는 보내지 않는다 */
  decision?: IQuestionDecision | null;
  /** 정해진 선택지의 글자. 둘이 같이 고른 것이거나, 결론으로 고른 것이거나, 묻기만 한 질문에 상대가 고른 것이다. 예전 서버는 보내지 않는다 */
  result?: string | null;
  /** 내가 이 질문의 대화를 마지막으로 본 뒤에 상대가 남긴 메시지 수. 예전 서버는 보내지 않는다 */
  unreadCount?: number;
  /** 목록에서 들어갈 묶음. 서버가 이 묶음 차례로 준다. 예전 서버는 보내지 않는다 */
  section?: TQuestionSection;
}

/** me는 내가 답할 차례이거나 새 대화가 있어서 탭 배지에 세는 질문이다. 고정한 질문도 내가 볼 것이 있으면 me다 */
export type TQuestionSection = "pinned" | "me" | "partner" | "done" | "archived";

export interface IQuestionPage {
  questions: IQuestionSummary[];
  /** 다음 쪽의 자리. 더 없거나 예전 서버면 비어 있다 */
  nextOffset?: number | null;
  /** 찾을 때 보고 있지 않은 쪽(진행 중이면 보관함)에 있는 수. 첫 쪽에만 있고, 예전 서버는 보내지 않는다 */
  elsewhere?: number;
}

/** 서버의 messageMaxRunes와 맞춘다 */
export const MESSAGE_MAX_LENGTH = 500;

export interface IQuestionMessage {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  /** 보낸 뒤 내용을 수정한 때. 예전 서버는 보내지 않는다 */
  editedAt?: string | null;
  /** 지운 때. 있으면 body에는 지웠다는 말만 있다. 예전 서버는 보내지 않는다 */
  deletedAt?: string | null;
}

export interface IQuestionAnswer {
  optionId: string | null;
  body: string | null;
  updatedAt: string;
  /** 같이 정하기에서 상대도 답한 뒤에 답을 바꾼 때. 예전 서버는 보내지 않는다 */
  changedAt?: string | null;
}

export interface IQuestion extends IQuestionSummary {
  options: { id: string; label: string; authorId: string }[];
  mine: IQuestionAnswer | null;
  /** 각자 답하기에서 공개 전이면 null */
  partner: IQuestionAnswer | null;
  revealed: boolean;
  canChange: boolean;
  /** 내가 만든 질문이고 상대가 아직 답하지 않았으면 고치거나 지울 수 있다 */
  canEdit: boolean;
  /** 내가 만든 질문이면 상대가 답한 뒤에도 질문 글은 고칠 수 있다. 예전 서버는 보내지 않는다 */
  canEditTitle?: boolean;
  myPokeAt: string | null;
  messages: IQuestionMessage[];
}

export const listQuestions = (q: string, archived: boolean, offset: number) =>
  request<IQuestionPage>(`/api/questions?q=${encodeURIComponent(q)}&archived=${archived}&offset=${offset}`);

export interface INewQuestion {
  title: string;
  kind: TQuestionKind;
  mode: TQuestionMode;
  options: string[];
  /** 고르기 질문에 내가 같이 고른 선택지의 글자. 내 답으로 같이 적힌다 */
  answer?: string;
  /** false면 나는 묻기만 하고 상대의 답만 기다린다 */
  authorAnswers: boolean;
}

export const createQuestion = (input: INewQuestion) => request<IQuestion>("/api/questions", { method: "POST", body: JSON.stringify(input) });

export const getQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}`);

export interface IQuestionEdit {
  title: string;
  /** 있던 선택지는 id를 같이 보내야 목록의 자리와 그 선택지를 고른 내 답이 남는다. 비우면 질문 글만 고친다 */
  options?: { id?: string; label: string }[];
  /** 비우면 종류를 그대로 둔다. kind를 바꾸면 내가 먼저 한 답은 지워진다 */
  form?: Pick<INewQuestion, "kind" | "mode" | "authorAnswers">;
}

/** 상대에게 다시 알리지 않는다 */
export const updateQuestion = (id: string, { form, ...input }: IQuestionEdit) =>
  request<IQuestion>(`/api/questions/${id}`, { method: "PUT", body: JSON.stringify({ ...input, ...form }) });

/** 상대에게 이미 간 알림과 소식은 남고, 그 주소로 열면 404가 온다 */
export const deleteQuestion = (id: string) => request<void>(`/api/questions/${id}`, { method: "DELETE" });

export const answerQuestion = (id: string, answer: { optionId?: string; body?: string }) =>
  request<IQuestion>(`/api/questions/${id}/answer`, { method: "PUT", body: JSON.stringify(answer) });

/** 갈린 답의 결론을 고른다. baseOptionId는 지금 화면에 보이는 결론이고, 그사이 상대가 다른 결론을 골랐으면 덮어쓰지 않고 409가 온다 */
export const decideQuestion = (id: string, input: { optionId: string; baseOptionId: string | null }) =>
  request<IQuestion>(`/api/questions/${id}/decision`, { method: "PUT", body: JSON.stringify(input) });

export const addQuestionOption = (id: string, label: string) =>
  request<IQuestion>(`/api/questions/${id}/options`, { method: "POST", body: JSON.stringify({ label }) });

export const addQuestionMessage = (id: string, body: string) =>
  request<IQuestion>(`/api/questions/${id}/messages`, { method: "POST", body: JSON.stringify({ body }) });

/** 내가 보낸 메시지만 수정한다. 상대에게 다시 알리지 않는다 */
export const updateQuestionMessage = (id: string, messageId: string, body: string) =>
  request<IQuestion>(`/api/questions/${id}/messages/${messageId}`, { method: "PUT", body: JSON.stringify({ body }) });

/** 내가 보낸 메시지의 글을 지운다. 그 자리는 두 사람 모두에게 지운 메시지로 남는다 */
export const deleteQuestionMessage = (id: string, messageId: string) =>
  request<IQuestion>(`/api/questions/${id}/messages/${messageId}`, { method: "DELETE" });

/** 이 질문의 대화를 지금까지 본 것으로 적는다 */
export const readQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}/read`, { method: "POST" });

export const pokeQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}/poke`, { method: "POST" });

/** 찔린 사람이 이따 답하겠다고 상대에게 알린다 */
export const answerLater = (id: string) => request<IQuestion>(`/api/questions/${id}/later`, { method: "POST" });

/** 두 사람이 같은 목록을 보니 고정과 보관도 같이 보인다 */
export const pinQuestion = (id: string, pinned: boolean) =>
  request<IQuestion>(`/api/questions/${id}/pinned`, { method: "PUT", body: JSON.stringify({ pinned }) });

export const archiveQuestion = (id: string, archived: boolean) =>
  request<IQuestion>(`/api/questions/${id}/archived`, { method: "PUT", body: JSON.stringify({ archived }) });
