export interface ICellMetrics {
  /** 1rem의 px */
  rem: number;
  /** 이름표 한 줄의 높이(px) */
  line: number;
}

// 화면이 낮아도 이름표 두 줄과 +n은 보이게 한다. 이보다 낮으면 달력이 화면보다 길어져 스크롤된다.
const MIN_LINES = 3;

/** 날짜 숫자와 lines줄이 들어가는 칸 높이. 칸의 py-1, size-6, gap-0.5와 같아야 한다 */
export const cellHeightOf = (lines: number, { rem, line }: ICellMetrics) => 2 * rem + lines * (line + rem / 8);

/** 남은 높이(room)를 주의 수로 나눈 한 주의 높이 */
export const monthRowsOf = ({ room, weekCount, metrics }: { room: number; weekCount: number; metrics: ICellMetrics }) => Math.max(Math.ceil(cellHeightOf(MIN_LINES, metrics)), Math.floor(room / weekCount));

/** 높이가 height인 칸에 들어가는 이름표 줄 수. +n도 한 줄을 차지한다 */
export const linesIn = (height: number, { rem, line }: ICellMetrics) => Math.max(MIN_LINES, Math.floor((height - 2 * rem) / (line + rem / 8)));
