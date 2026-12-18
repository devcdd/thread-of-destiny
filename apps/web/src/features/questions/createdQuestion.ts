// 방금 만든 질문. 내 답 없이 만들었으면 상세 화면이 내 답 칸을 눈에 띄게 한다. 다른 질문을 만들면 바뀐다.
let lastCreatedId: string | undefined;

export const markCreatedQuestion = (id: string) => {
  lastCreatedId = id;
};

export const isJustCreatedQuestion = (id: string) => lastCreatedId === id;
