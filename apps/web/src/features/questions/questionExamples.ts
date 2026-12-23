import type { TQuestionType } from "./questionTypes";

export interface IQuestionExample {
  /** 새 질문 주소의 ?example= 값 */
  id: string;
  title: string;
  type: TQuestionType;
  /** 고르는 질문의 선택지. 글로 답하는 질문은 비운다 */
  options: string[];
  /** 내 답으로 미리 골라 둘 선택지의 자리 */
  answer?: number;
}

/** 질문이 하나도 없을 때 눌러서 고쳐 보내는 예시. 세 종류를 하나씩 보여 준다 */
export const QUESTION_EXAMPLES: IQuestionExample[] = [
  { id: "eat", title: "이번 주말에 뭐 먹을까?", type: "together", options: ["고기", "초밥", "파스타"] },
  { id: "go", title: "같이 여행 간다면 어디로 갈까?", type: "match", options: ["바다", "산", "낯선 도시"] },
  { id: "hear", title: "요즘 나한테 제일 듣고 싶은 말은?", type: "write", options: [] },
];

export const questionExampleOf = (id: string | undefined) => QUESTION_EXAMPLES.find(example => example.id === id);
