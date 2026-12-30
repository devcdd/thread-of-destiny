// 채팅과 업무모드 채팅이 함께 쓰는 화면 틀

/** 창 대신 메시지 목록만 스크롤한다 */
export const PINNED_MAIN = "fixed inset-x-0 top-0 flex h-[calc(100dvh-var(--kb,0px))] flex-col bg-paper pt-[max(0.75rem,env(safe-area-inset-top))]";

/** 입력 막대 아래에 비우는 높이. 막대의 아래 여백(0.625rem)은 빼고, 키보드가 올라오면 그만큼 줄인다 */
export const BOTTOM_SPACE = "max(0px, calc(env(safe-area-inset-bottom) - 0.625rem - var(--kb, 0px)))";

/** 목록 끝에서 이만큼 안이면 맨 아래를 보는 것으로 친다 */
export const END_SLOP_PX = 24;

/** 목록 끝에서 이보다 멀리 올라가면 맨 아래로 가는 버튼을 띄운다 */
export const FAR_FROM_END_PX = 240;
