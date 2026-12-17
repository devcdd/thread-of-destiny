import { request } from "@/shared/api/client";

export type TQuestionKind = "choice" | "text";
export type TQuestionMode = "each" | "together";

export interface IQuestionSummary {
  id: string;
  title: string;
  kind: TQuestionKind;
  mode: TQuestionMode;
  authorId: string;
  createdAt: string;
  mineAnswered: boolean;
  partnerAnswered: boolean;
  /** 상대가 나를 찔렀고 내가 아직 답하지 않았을 때만 있다 */
  pokedAt: string | null;
  messageCount: number;
  /** 고정한 질문은 목록 맨 위에 온다 */
  pinnedAt: string | null;
  /** 보관한 질문은 보관함에만 나온다. 보관하면 고정은 풀린다 */
  archivedAt: string | null;
}

export interface IQuestionAnswer {
  optionId: string | null;
  body: string | null;
  updatedAt: string;
}

export interface IQuestion extends IQuestionSummary {
  options: { id: string; label: string; authorId: string }[];
  mine: IQuestionAnswer | null;
  /** 각자 답하기에서 공개 전이면 null */
  partner: IQuestionAnswer | null;
  revealed: boolean;
  canChange: boolean;
  myPokeAt: string | null;
  messages: { id: string; authorId: string; body: string; createdAt: string }[];
}

export const listQuestions = (q: string, archived = false) =>
  request<{ questions: IQuestionSummary[] }>(`/api/questions?q=${encodeURIComponent(q)}&archived=${archived}`).then(({ questions }) => questions);

export const createQuestion = (input: { title: string; kind: TQuestionKind; mode: TQuestionMode; options: string[] }) =>
  request<IQuestion>("/api/questions", { method: "POST", body: JSON.stringify(input) });

export const getQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}`);

export const answerQuestion = (id: string, answer: { optionId?: string; body?: string }) =>
  request<IQuestion>(`/api/questions/${id}/answer`, { method: "PUT", body: JSON.stringify(answer) });

export const addQuestionOption = (id: string, label: string) =>
  request<IQuestion>(`/api/questions/${id}/options`, { method: "POST", body: JSON.stringify({ label }) });

export const addQuestionMessage = (id: string, body: string) =>
  request<IQuestion>(`/api/questions/${id}/messages`, { method: "POST", body: JSON.stringify({ body }) });

export const pokeQuestion = (id: string) => request<IQuestion>(`/api/questions/${id}/poke`, { method: "POST" });

/** 두 사람이 같은 목록을 보니 고정과 보관도 같이 보인다 */
export const pinQuestion = (id: string, pinned: boolean) =>
  request<IQuestion>(`/api/questions/${id}/pinned`, { method: "PUT", body: JSON.stringify({ pinned }) });

export const archiveQuestion = (id: string, archived: boolean) =>
  request<IQuestion>(`/api/questions/${id}/archived`, { method: "PUT", body: JSON.stringify({ archived }) });
