// 날짜는 서버와 같은 YYYY-MM-DD 문자열로 다룬다. Date로 바꾸면 기기 시간대에 따라 하루가 밀릴 수 있어서
// 계산할 때만 UTC 자정으로 만들어 쓴다.

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

const toUtc = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
};

const fromUtc = (date: Date) => date.toISOString().slice(0, 10);

export const monthOf = (day: string) => day.slice(0, 7);

/** 사귄 날을 1일째로 센다 */
export const daysTogether = (startedOn: string, today: string) => countDays(startedOn, today);

/** from과 to를 모두 넣어 센 날 수 */
export const countDays = (from: string, to: string) => Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000) + 1;

const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

/** 기기 시간대와 상관없이 한국 시간의 오늘. 서버가 오늘을 알려 주지 않는 화면에서 쓴다 */
export const koreanToday = () => dayFormat.format(new Date());

/** 서버 시각이 한국 시간으로 며칠인지(YYYY-MM-DD) */
export const koreanDayOf = (iso: string) => dayFormat.format(new Date(iso));

const clockFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** 한국 시간의 지금 시각(HH:MM). 일정의 startTime, endTime과 같은 꼴이라 글자로 견준다 */
export const koreanClock = (now = new Date()) => clockFormat.format(now);

/** 오늘 말고도 지난 이틀(어제, 그제)은 이용권 없이 쓸 수 있다. 서버의 graceDays와 맞춘다 */
export const GRACE_DAYS = 2;

/** 기기 시계가 한국 시간과 다른지. 앱의 날짜와 시각은 모두 한국 시간이라, 해외에 있으면 기기 시계와 어긋난다 */
export const isAwayFromKorea = (now = new Date()) => now.getTimezoneOffset() !== -9 * 60;

export const addMonths = (month: string, delta: number) => {
  const date = toUtc(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return fromUtc(date).slice(0, 7);
};

export const addDays = (day: string, delta: number) => {
  const date = toUtc(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return fromUtc(date);
};

/** 11월 30일 (월). 올해가 아니면 지난해 날짜와 헷갈리지 않게 2025년 11월 30일 (일)처럼 연도를 붙인다 */
export const formatDayLabel = (day: string, today = koreanToday()) => {
  const date = toUtc(day);
  const year = day.slice(0, 4) === today.slice(0, 4) ? "" : `${date.getUTCFullYear()}년 `;
  return `${year}${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 (${WEEKDAYS[date.getUTCDay()]})`;
};

/** 11월 30일 (월)부터 12월 2일 (수)까지 3일. 하루면 그날만 쓴다 */
export const formatDayRange = (startsOn: string, endsOn: string, today = koreanToday()) =>
  startsOn === endsOn ? formatDayLabel(startsOn, today) : `${formatDayLabel(startsOn, today)}부터 ${formatDayLabel(endsOn, today)}까지 ${countDays(startsOn, endsOn)}일`;

/** 2026년 11월 */
export const formatMonthLabel = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${y}년 ${m}월`;
};

export const WEEKDAY_LABELS = WEEKDAYS;

/** 0이 일요일이다. WEEKDAY_LABELS의 자리와 같다 */
export const weekdayOf = (day: string) => toUtc(day).getUTCDay();

/** 한 주를 시작하는 요일. weekdayOf처럼 0이 일요일, 1이 월요일이다 */
export type TWeekStart = 0 | 1;

/** 달력의 왼쪽 칸부터 놓을 요일 */
export const weekdaysFrom = (weekStart: TWeekStart) => WEEKDAYS.map((_, index) => (index + weekStart) % 7);

/** 달력 칸. weekStart부터 시작하고, 앞뒤 빈칸은 null이다 */
export const monthGrid = (month: string, weekStart: TWeekStart): (string | null)[][] => {
  const first = toUtc(`${month}-01`);
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: (first.getUTCDay() - weekStart + 7) % 7 }, () => null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
};

/** "19:00"을 "오후 7:00"으로 */
export const formatClock = (clock: string) => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}`;
};

/** "오후 7:00 ~ 9:00"처럼 쓴다. 오전에서 오후로 넘어가면 "오전 11:00 ~ 오후 1:00"이다 */
export const formatClockRange = (start: string, end: string) => {
  const [from, to] = [formatClock(start), formatClock(end)];
  return `${from} ~ ${from.slice(0, 2) === to.slice(0, 2) ? to.slice(3) : to}`;
};

/** 그달 첫날과 마지막 날 */
export const monthRange = (month: string) => {
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  return { from: `${month}-01`, to: last };
};

const timeFormat = new Intl.DateTimeFormat("ko-KR", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Seoul",
});

/** 서버 시각을 한국 시간 "오후 9:30"으로 보여 준다 */
export const formatTime = (iso: string) => timeFormat.format(new Date(iso));

const monthDayFormat = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" });
const yearMonthDayFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Seoul" });

/** 서버 시각을 한국 시간 "12월 3일"로 보여 준다. 올해가 아니면 앞에 연도를 붙인다 */
export const formatWrittenDay = (iso: string, today = koreanToday()) => (koreanDayOf(iso).slice(0, 4) === today.slice(0, 4) ? monthDayFormat : yearMonthDayFormat).format(new Date(iso));

/** 서버 시각을 한국 시간 "12월 3일 오후 9:30"으로 보여 준다. 올해가 아니면 앞에 연도를 붙인다 */
export const formatWrittenAt = (iso: string, today = koreanToday()) => `${formatWrittenDay(iso, today)} ${formatTime(iso)}`;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 방금(5분 안), 12분 전, 3시간 전, 2일 전, 4달 전, 1년 전. 달은 30일, 해는 365일로 센다 */
export const formatRelativeTime = (iso: string, now = Date.now()) => {
  const elapsed = now - new Date(iso).getTime();
  if (elapsed < 5 * MINUTE) return "방금";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}분 전`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}시간 전`;
  const days = Math.floor(elapsed / DAY);
  if (days < 30) return `${days}일 전`;
  if (days < 365) return `${Math.floor(days / 30)}달 전`;
  return `${Math.floor(days / 365)}년 전`;
};

const dateTimeFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

/** 서버 시각을 한국 시간 "2026년 12월 2일 오후 9:30"으로 보여 준다 */
export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));

/** 이용권 없이 새 글을 쓸 수 있는 날인지. 오늘과 유예 기간 안의 지난 날이다 */
export const isFreeToWrite = (day: string, today: string) => day <= today && day >= addDays(today, -GRACE_DAYS);

/**
 * 일정 알림이 갈 때(epoch ms). 서버처럼 한국 시간으로 계산한다. remindMinutes가 null이면 undefined.
 * 종일 일정(startTime 없음)은 그날 0시 기준이라 remindMinutes가 0 이하다
 */
export const reminderAt = (startsOn: string, startTime: string, remindMinutes: number | null) => {
  if (remindMinutes === null || !startsOn) return undefined;
  return Date.parse(`${startsOn}T${startTime || "00:00"}:00+09:00`) - remindMinutes * 60_000;
};
