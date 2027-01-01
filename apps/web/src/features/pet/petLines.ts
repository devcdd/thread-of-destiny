import type { IWeather } from "@/features/map/api";
import type { IPet, IPetHistory, TPetAction } from "@/features/pet/api";
import { WANTS_CARE } from "@/features/pet/careRules";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";
import { bottomedGaugeOf, isCollapsed, type IMoodInfo } from "@/features/pet/mood";
import { countDays, daysTogether, koreanClock, koreanDayOf, weekdayOf } from "@/shared/lib/dates";
import { josa } from "@/shared/lib/josa";

/** 말풍선은 줄을 바꾸지 않고 모자를 가린다. 닉네임이 길어서 이보다 길어진 말은 하지 않는다 */
export const MAX_LINE = 24;

const fittingOf = (groups: string[][]) => groups.map(lines => lines.filter(line => line.length <= MAX_LINE)).filter(lines => lines.length > 0);

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** 캐릭터가 할 말을 고를 때 보는 것 */
export interface ITalkContext {
  stats: IPet["stats"];
  /** 캐릭터의 주인이 고른 상태 */
  mood?: IMoodInfo;
  /** 캐릭터가 받은 돌보기 */
  history?: IPetHistory[];
  now: Date;
  /** 캐릭터 방의 창밖 날씨 */
  outside?: IWeather | null;
}

export interface ICareContext extends ITalkContext {
  /** 말을 듣는 내가 있는 곳의 날씨 */
  myWeather?: IWeather | null;
  /** 오늘이 기념일이나 생일이면 그 이름. 생일은 서버가 "{닉네임} 생일"로 준다 */
  fever?: string;
  level?: number;
  startedOn?: string;
  myName?: string;
  partnerName?: string;
}

export interface IMineContext extends ITalkContext {
  partnerName: string;
  /** 상대가 꾸며 준 것에 기뻐하는 동안 */
  isDelighted: boolean;
}

type TSlot = "dawn" | "morning" | "lunch" | "afternoon" | "evening" | "night";

const SLOT_ENDS: [TSlot, number][] = [
  ["dawn", 5],
  ["morning", 11],
  ["lunch", 14],
  ["afternoon", 18],
  ["evening", 21],
  ["night", 24],
];
const OUTING_SLOTS: TSlot[] = ["morning", "lunch", "afternoon", "evening"];

const slotOf = (now: Date) => {
  const hour = Number(koreanClock(now).slice(0, 2));
  return SLOT_ENDS.find(([, end]) => hour < end)![0];
};

const COLLAPSED = ["흑흑… 아무도 안 돌봐 줘", "나 좀 일으켜 줘…"];
const FIRST_MEETING = ["반가워! 배고픈데 밥 줄래?"];

// 몇 시간만 지나도 기분이 바닥나서 들어올 때 가장 자주 듣는 말이다. 게이지마다 하나뿐이면 늘 같은 말로 맞는다.
const BOTTOMED: Record<TGaugeKey, string[]> = {
  fullness: ["배고파서 힘이 없어…", "밥 냄새가 나는 것 같아…", "배가 등에 붙겠어…"],
  energy: ["잠이 부족해… 재워 줘", "눈이 막 감긴다…", "서서도 잘 수 있겠어…"],
  happiness: ["흥, 나 삐졌어!", "나 지금 삐진 거 알지?", "안아 줘야 풀릴 거야!"],
};

const WANTS: Record<TGaugeKey, string[]> = {
  fullness: ["배고파…", "배에서 꼬르륵 소리 나", "자꾸 밥 생각만 나…", "뭐 맛있는 거 없어?"],
  energy: ["졸려…", "하암… 눈이 자꾸 감겨", "침대가 날 불러…", "조금만 자고 싶다…"],
  happiness: ["심심해…", "나랑 놀아 줘~", "노래 한 곡 불러 줄래?", "꼭 안아 주면 좋겠다~"],
};

/** 하루 넘게 만에 왔을 때 바닥난 게이지의 말에 이어서 한다 */
const COMEBACK = ["그래도 와 줘서 좋다…", "많이 보고 싶었어…"];
const LONG_COMEBACK = ["이게 얼마 만이야…", "잊지 않고 와 줬구나…"];
const QUICK_RETURN = ["또 왔네? 헤헤", "금방 또 보니까 좋다!", "나 보러 또 온 거야?"];

const SLOT_GREETINGS: Record<TSlot, string[]> = {
  dawn: ["안 자고 나 보러 왔어?"],
  morning: ["좋은 아침! 잘 잤어?", "아침부터 보니까 좋다!"],
  lunch: ["점심 먹고 온 거야?", "점심시간에 와 줬네!"],
  afternoon: ["나른했는데 딱 왔네!"],
  evening: ["오늘 하루 잘 보냈어?", "수고했어, 얼른 들어와!"],
  night: ["자기 전에 보러 온 거야?", "잠들기 전에 보니까 좋다"],
};

const WANT_GREETINGS: Record<TGaugeKey, string> = {
  fullness: "왔다! 나 배고팠어~",
  energy: "하암… 왔어?",
  happiness: "왔구나! 심심했어~",
};

const SLOT_LINES: Record<TSlot, string[]> = {
  dawn: ["아직 안 자? 얼른 자자", "새벽은 참 조용하다…", "이 시간까지 뭐 하고 있었어?"],
  morning: ["오늘도 좋은 하루!", "아침은 챙겨 먹었어?", "오늘은 뭐 할 거야?"],
  lunch: ["점심은 뭐 먹을 거야?", "점심 맛있게 먹어!", "밥 먹고 나면 꼭 졸리더라"],
  afternoon: ["오후엔 원래 좀 나른해", "잠깐 쉬었다 해도 돼", "간식 먹기 딱 좋은 시간이야"],
  evening: ["저녁은 챙겨 먹었어?", "오늘 하루 어땠어?", "오늘도 고생 많았어"],
  night: ["얼른 씻고 푹 쉬어", "잘 자, 내 꿈 꿔!", "내일은 더 좋은 하루일 거야"],
};

const isOpenSky = ({ kind }: IWeather) => kind === "clear" || kind === "partly";

const OUTSIDE_LINES: { when: (weather: IWeather, slot: TSlot) => boolean; lines: string[] }[] = [
  { when: ({ kind, night }) => kind === "clear" && !night, lines: ["오늘 하늘 진짜 맑다!", "햇살이 방까지 들어왔어"] },
  { when: ({ kind, night }) => kind === "clear" && night, lines: ["창밖에 별이 보여!"] },
  { when: ({ kind, night }) => kind === "partly" && !night, lines: ["구름이 둥실둥실 떠간다"] },
  { when: ({ kind, night }) => kind === "cloudy" && !night, lines: ["하늘이 잔뜩 흐리네"] },
  { when: ({ kind, night }) => kind === "cloudy" && night, lines: ["흐려서 별이 안 보이네"] },
  { when: ({ kind }) => kind === "rain", lines: ["빗소리 듣고 있으면 좋아", "비 온다… 부침개 먹고 싶다"] },
  { when: ({ kind }) => kind === "snow", lines: ["와, 눈 온다! 눈이야!", "눈사람 만들러 가고 싶다"] },
  // golden은 해가 뜰 무렵에도 켜진다.
  { when: (weather, slot) => isOpenSky(weather) && !!weather.golden && (slot === "afternoon" || slot === "evening"), lines: ["창밖에 노을 진다!"] },
  { when: weather => isOpenSky(weather) && !weather.night && weather.tempC >= 12 && weather.tempC <= 25, lines: ["걷기 딱 좋은 날씨다!"] },
  { when: ({ tempC }) => tempC >= 30, lines: ["너무 더워… 녹을 것 같아", "더운 날엔 팥빙수지!"] },
  { when: ({ tempC }) => tempC <= 0, lines: ["밖은 진짜 춥겠다, 으으", "추운 날엔 이불 속이 최고야"] },
];

const MY_WEATHER_LINES: { when: (weather: IWeather) => boolean; line: string }[] = [
  { when: ({ kind }) => kind === "rain", line: "비 오는데 우산 챙겼어?" },
  { when: ({ kind }) => kind === "snow", line: "눈길 조심해서 다녀!" },
  { when: ({ tempC }) => tempC <= 5, line: "추우니까 따뜻하게 입어!" },
  { when: ({ tempC }) => tempC >= 30, line: "더우니까 물 자주 마셔!" },
];

const SPRING = ["딸기 먹고 싶다~", "꽃 보러 가고 싶어!", "봄이라 자꾸 하품 나와"];
const SUMMER = ["수박 한 통 다 먹고 싶다", "우리 바다 보러 갈래?", "여름엔 역시 아이스크림!"];
const AUTUMN = ["군고구마 먹고 싶다~", "단풍 보러 가자!", "가을엔 뭐든 다 맛있어"];
const WINTER = ["붕어빵 보이면 꼭 사 와!", "눈 쌓이면 눈싸움하자!", "귤은 아무리 먹어도 안 질려"];
/** 1월부터 12월까지 */
const MONTH_LINES = [WINTER, WINTER, SPRING, SPRING, SPRING, SUMMER, SUMMER, SUMMER, AUTUMN, AUTUMN, AUTUMN, WINTER];

const DATE_LINES: Record<string, string[]> = {
  "01-01": ["새해 복 많이 받아!", "올해도 우리 잘 지내자!"],
  "02-14": ["오늘은 초콜릿 먹는 날이야!"],
  "03-14": ["오늘은 사탕 먹는 날이야!"],
  "11-11": ["오늘 빼빼로 나눠 먹자!"],
  "12-24": ["내일이 크리스마스야!"],
  "12-25": ["메리 크리스마스!"],
  "12-31": ["올 한 해도 고생 많았어"],
};

const CARING_LINES = ["물 한 잔 마시고 와!", "기지개 한번 쭉 켜 봐", "밥 거르면 안 돼, 알지?", "무리하지 말고 쉬엄쉬엄해", "힘든 일 있으면 말해 줘"];
const LOVE_LINES = ["네가 있어서 참 좋아", "너만 보면 웃음이 나", "내가 많이 좋아하는 거 알지?", "이따가 또 와 줄 거지?"];

const ALONE_LINES = ["창밖 구경하고 있었어", "혼자 춤춰 봤어. 비밀이야!", "콧노래 부르고 있었어~", "방 청소했어. 티 나지?"];
const SLOT_ALONE_LINES: Partial<Record<TSlot, string[]>> = {
  morning: ["좋은 꿈 꿨는데 까먹었어"],
  afternoon: ["책 읽다가 깜빡 졸았어"],
  evening: ["아까 낮잠 잤어. 개운해!"],
};

/** 부르는 말. "공주님"처럼 님으로 끝나는 닉네임에는 "아"를 붙이면 어색해서 그대로 부른다 */
const callOf = (name: string) => (name.endsWith("님") ? name : josa(name, "아", "야"));

/** 60 밑으로 내려간 게이지 가운데 가장 모자란 것 */
const lackingGaugeOf = (stats: IPet["stats"]) =>
  GAUGES.map(({ key }) => key)
    .filter(key => stats[key] < WANTS_CARE)
    .sort((a, b) => stats[a] - stats[b])[0];

const sinceLastCare = ({ history = [], now }: ITalkContext) => (history.length === 0 ? undefined : now.getTime() - Math.max(...history.map(({ lastAt }) => Date.parse(lastAt))));

const outsideLinesOf = ({ outside, now }: ITalkContext) => (outside ? OUTSIDE_LINES.filter(({ when }) => when(outside, slotOf(now))).flatMap(({ lines }) => lines) : []);

const aloneLinesOf = ({ now }: ITalkContext) => [...ALONE_LINES, ...(SLOT_ALONE_LINES[slotOf(now)] ?? [])];

const myWeatherLinesOf = ({ myWeather, now }: ICareContext) => (myWeather && OUTING_SLOTS.includes(slotOf(now)) ? MY_WEATHER_LINES.filter(({ when }) => when(myWeather)).map(({ line }) => line) : []);

const weekdayLinesOf = (today: string, slot: TSlot) => {
  const weekday = weekdayOf(today);
  if (weekday === 1 && slot === "morning") return ["월요일이네. 힘내자!"];
  if (weekday === 5) return ["내일은 주말이야!"];
  // 일요일 저녁에는 주말이 다 갔다.
  if (weekday === 6 || (weekday === 0 && slot !== "evening" && slot !== "night")) return ["주말엔 뭐 하고 놀까?"];
  return [];
};

const feverLinesOf = ({ fever, myName, partnerName }: ICareContext) => {
  if (!fever) return [];
  if (fever === `${partnerName} 생일`) return ["오늘 내 생일이야! 히히", "생일이라 기분 최고야!"];
  if (fever === `${myName} 생일`) return ["생일 축하해! 사랑해~", ...(myName ? [`${callOf(myName)}, 생일 축하해!`] : [])];
  return [`오늘이 우리 ${josa(fever, "이래", "래")}!`, "특별한 날이라 설레!"];
};

/** 일주일 안에 돌아오는 100일 단위 기념일이나 n주년 */
const upcomingOf = (startedOn: string, today: string) => {
  const days = daysTogether(startedOn, today);
  const hundred = Math.ceil(days / 100) * 100;
  const startYear = Number(startedOn.slice(0, 4));
  const passed = Number(today.slice(0, 4)) - startYear;
  const years = [passed, passed + 1].map(n => ({ title: `${n}주년`, left: countDays(today, `${startYear + n}${startedOn.slice(4)}`) - 1 }));
  return [...years, { title: `${hundred}일`, left: hundred - days }].filter(({ left }) => left > 0 && left <= 7).sort((a, b) => a.left - b.left)[0];
};

const togetherLinesOf = ({ startedOn, fever }: ICareContext, today: string) => {
  if (!startedOn || fever) return [];
  const upcoming = upcomingOf(startedOn, today);
  return [
    `오늘로 우리 ${daysTogether(startedOn, today).toLocaleString("ko-KR")}일째야!`,
    ...(upcoming ? [upcoming.left === 1 ? `내일이면 우리 ${upcoming.title}이야!` : `${upcoming.left}일 뒤면 우리 ${upcoming.title}이야!`] : []),
  ];
};

const levelLinesOf = ({ level = 0 }: ICareContext) => [
  ...(level >= 5 ? [`애정 레벨이 벌써 ${josa(String(level), "이야", "야")}!`] : []),
  ...(level >= 10 ? ["네 발소리만 들어도 알아"] : []),
  ...(level >= 20 ? ["이제 눈빛만 봐도 통해"] : []),
  ...(level >= 30 ? ["너랑 있을 때가 제일 편해"] : []),
];

/** 상황이 바뀌면 바로 하는 말. 주인이 고른 상태와 바닥난 게이지가 여기 들어서, 이 말이 있으면 인사나 평소 말보다 먼저다 */
export const careCueOf = ({ stats, mood, history }: Pick<ITalkContext, "stats" | "mood" | "history">): string[] | undefined => {
  if (mood) return [mood.line];
  if (isCollapsed(stats)) return COLLAPSED;
  if (history?.length === 0) return FIRST_MEETING;
  const bottomed = bottomedGaugeOf(stats);
  return bottomed && BOTTOMED[bottomed.key];
};

/** 화면을 열 때 한 번 하는 말. 묶음으로 돌려주고 비어 있으면 인사하지 않는다 */
export const careGreetingsOf = (context: ICareContext): string[][] => {
  const { stats, mood, now, myName } = context;
  const away = sinceLastCare(context);
  if (careCueOf(context)) {
    if (mood || away === undefined || away < DAY) return [];
    return [away < 3 * DAY ? COMEBACK : LONG_COMEBACK];
  }
  const today = koreanDayOf(now.toISOString());
  const isFirstToday = away === undefined || koreanDayOf(new Date(now.getTime() - away).toISOString()) !== today;
  const special = [...feverLinesOf(context), ...(DATE_LINES[today.slice(5)] ?? [])];
  if (isFirstToday && special.length > 0) return fittingOf([special]);
  if (away !== undefined && away < HOUR) return [QUICK_RETURN];
  const slot = slotOf(now);
  const hasSlept = away === undefined || away >= 4 * HOUR;
  const lacking = lackingGaugeOf(stats);
  return fittingOf([
    slot === "morning" && !hasSlept ? [] : SLOT_GREETINGS[slot],
    ["왔어? 반가워!", "어서 와~", "방금 네 생각 하고 있었어", ...(myName ? [`${callOf(myName)}, 왔어?`] : [])],
    lacking ? [WANT_GREETINGS[lacking]] : [],
  ]);
};

/** 가만히 둘 때 가끔 하는 말. 비슷한 말이 많은 묶음만 나오지 않게 묶음째 돌려준다. said는 지금까지 한 말이고 마지막이 가장 최근이다 */
export const careTalkOf = (context: ICareContext, said: string[] = []): string[][] => {
  const { stats, now, myName } = context;
  const cue = careCueOf(context);
  if (cue) {
    const bottomed = bottomedGaugeOf(stats);
    return [bottomed && cue === BOTTOMED[bottomed.key] ? [...cue, ...WANTS[bottomed.key]] : cue];
  }
  const today = koreanDayOf(now.toISOString());
  const slot = slotOf(now);
  const calm = [
    SLOT_LINES[slot],
    outsideLinesOf(context),
    myWeatherLinesOf(context),
    MONTH_LINES[Number(today.slice(5, 7)) - 1]!,
    [...(DATE_LINES[today.slice(5)] ?? []), ...weekdayLinesOf(today, slot)],
    togetherLinesOf(context, today),
    CARING_LINES,
  ];
  const lacking = lackingGaugeOf(stats);
  // 기분은 두 시간 반이면 60 밑으로 내려가서, 바라는 것만 말하면 하루 내내 같은 말을 한다. 표정이 밝지 않으니 들뜬 말은 뺀다.
  if (lacking) return WANTS[lacking].includes(said.at(-1) ?? "") ? fittingOf(calm) : [WANTS[lacking]];
  return fittingOf([...calm, feverLinesOf(context), [...LOVE_LINES, ...(myName ? [`${callOf(myName)}~ 그냥 불러 봤어`, `${callOf(myName)}, 오늘도 좋아해!`] : [])], aloneLinesOf(context), levelLinesOf(context)]);
};

/** 상대가 돌봐 준 것을 말하는 동안 */
const RECENT_CARE_MS = 3 * HOUR;

const CARED_LINES: Record<TPetAction, (partnerName: string) => string> = {
  feed: name => `${josa(name, "이", "가")} 밥 챙겨 줬어!`,
  snack: name => `${josa(name, "이", "가")} 간식 챙겨 줬어!`,
  sleep: name => `${josa(name, "이", "가")} 푹 재워 줬어!`,
  walk: name => `${josa(name, "이랑", "랑")} 산책 다녀왔어!`,
  hug: name => `${josa(name, "이", "가")} 꼭 안아 줬어!`,
  pat: name => `${josa(name, "이", "가")} 쓰다듬어 줬어!`,
  sing: name => `${josa(name, "이", "가")} 노래 불러 줬어!`,
  love: name => `${josa(name, "이", "가")} 사랑한대! 히히`,
};

const MINE_WANTS: Record<TGaugeKey, (partnerName: string) => string[]> = {
  fullness: name => ["배고파…", `${josa(name, "이", "가")} 밥 주면 좋겠다~`],
  energy: name => ["졸려…", `${josa(name, "이", "가")} 재워 주면 좋겠다~`],
  happiness: name => ["심심해…", `${josa(name, "이랑", "랑")} 놀고 싶다~`],
};

const caredLinesOf = ({ history = [], now, partnerName }: IMineContext) =>
  history.filter(({ lastAt }) => now.getTime() - Date.parse(lastAt) < RECENT_CARE_MS).flatMap(({ action }) => CARED_LINES[action]?.(partnerName) ?? []);

/** '나' 화면을 열 때 내 캐릭터가 한 번 하는 말 */
export const mineGreetingsOf = (context: IMineContext): string[][] => {
  const { stats, mood, partnerName, isDelighted } = context;
  if (mood || isDelighted || bottomedGaugeOf(stats)) return [];
  const cared = fittingOf([caredLinesOf(context)]);
  if (cared.length > 0) return cared;
  const lacking = lackingGaugeOf(stats);
  return lacking ? fittingOf([MINE_WANTS[lacking](partnerName)]) : [["나 보러 왔구나! 히히", "왔어? 나 잘 지내고 있어!"]];
};

/** '나' 화면에서 내 캐릭터가 가끔 하는 말. 게이지가 바닥나도 상대를 탓하지 않고 얌전히 기다린다 */
export const mineTalkOf = (context: IMineContext, said: string[] = []): string[][] => {
  const { stats, mood, partnerName, isDelighted } = context;
  if (mood) return [[mood.line]];
  if (!isDelighted && bottomedGaugeOf(stats)) return fittingOf([[`${josa(partnerName, "이", "가")} 언제 오려나~`, `${josa(partnerName, "이", "가")} 보고 싶다~`, "얌전히 기다리는 중이야"]]);
  const calm = [
    caredLinesOf(context),
    [`${josa(partnerName, "은", "는")} 지금 뭐 하고 있을까?`, `${josa(partnerName, "이랑", "랑")} 노는 게 제일 재밌어`, `${partnerName}한테 안부 전해 줘!`],
    ["나를 눌러서 상태를 골라 줘!"],
    outsideLinesOf(context),
  ];
  const lacking = isDelighted ? undefined : lackingGaugeOf(stats);
  if (!lacking) return fittingOf([...calm, aloneLinesOf(context)]);
  const wants = MINE_WANTS[lacking](partnerName);
  return fittingOf(wants.includes(said.at(-1) ?? "") ? calm : [wants]);
};

const pickOne = <T,>(list: T[], random: () => number): T | undefined => list[Math.floor(random() * list.length)];

/** 묶음 하나를 고르고 그 안에서 아직 하지 않은 말을 고른다. 모두 한 말이면 한 지 가장 오래된 말이다. said는 지금까지 한 말이고 마지막이 가장 최근이다 */
export const pickLine = (groups: string[][], said: string[], random = Math.random): string | undefined => {
  const fresh = groups.map(lines => lines.filter(line => !said.includes(line))).filter(lines => lines.length > 0);
  if (fresh.length > 0) return pickOne(pickOne(fresh, random)!, random);
  return groups.flat().sort((a, b) => said.lastIndexOf(a) - said.lastIndexOf(b))[0];
};
