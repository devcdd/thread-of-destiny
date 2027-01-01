import { describe, expect, it } from "vitest";
import type { IWeather, TWeatherKind } from "@/features/map/api";
import type { IPetHistory, TPetAction } from "./api";
import { moodInfoOf, MOODS } from "./mood";
import { careCueOf, careGreetingsOf, careTalkOf, MAX_LINE, mineGreetingsOf, mineTalkOf, pickLine, type ICareContext, type IMineContext } from "./petLines";

const FULL = { fullness: 100, energy: 100, happiness: 100 };
const HUNGRY = { fullness: 40, energy: 90, happiness: 90 };

// 2027-04-14는 수요일이라 요일에 딸린 말이 섞이지 않는다.
const kst = (clock: string, day = "2027-04-14") => new Date(`${day}T${clock}:00+09:00`);
const hoursBefore = (at: Date, hours: number) => new Date(at.getTime() - hours * 60 * 60 * 1000);
const caredAt = (at: Date, action: TPetAction = "feed"): IPetHistory => ({ action, count: 1, lastAt: at.toISOString() });

const careAt = (now: Date, rest: Partial<ICareContext> = {}): ICareContext => ({ stats: FULL, now, history: [caredAt(hoursBefore(now, 5))], myName: "서연", partnerName: "도윤", level: 1, ...rest });
const mineAt = (now: Date, rest: Partial<IMineContext> = {}): IMineContext => ({ stats: FULL, now, history: [], partnerName: "도윤", isDelighted: false, ...rest });
const weatherOf = (kind: TWeatherKind, rest: Partial<IWeather> = {}): IWeather => ({ kind, tempC: 18, night: false, ...rest });

const linesAt = (context: ICareContext) => [...careGreetingsOf(context), ...careTalkOf(context)].flat();
const textAt = (context: ICareContext) => linesAt(context).join("\n");

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:30`);

describe("먼저 하는 말", () => {
  it("주인이 고른 상태가 바닥난 게이지보다도 먼저고, 그동안은 그 말만 한다", () => {
    const sad = moodInfoOf("sad")!;
    const context = careAt(kst("09:00"), { mood: sad, stats: { fullness: 0, energy: 0, happiness: 0 } });
    expect(careCueOf(context)).toEqual([sad.line]);
    expect(careGreetingsOf(context)).toEqual([]);
    expect(careTalkOf(context)).toEqual([[sad.line]]);
  });

  it("바닥난 게이지의 말이 인사보다 먼저다", () => {
    const context = careAt(kst("09:00"), { stats: { fullness: 5, energy: 80, happiness: 80 } });
    expect(careCueOf(context)).toContain("배고파서 힘이 없어…");
    expect(careGreetingsOf(context)).toEqual([]);
  });

  it("하루 넘게 만에 오면 바닥난 게이지의 말에 이어서 반가워한다", () => {
    const now = kst("19:00");
    const greetingsAfter = (hours: number) => careGreetingsOf(careAt(now, { stats: { fullness: 0, energy: 20, happiness: 0 }, history: [caredAt(hoursBefore(now, hours))] })).flat();
    expect(greetingsAfter(30)).toContain("그래도 와 줘서 좋다…");
    expect(greetingsAfter(100)).toContain("이게 얼마 만이야…");
  });

  it("넉넉하면 정해진 말이 없다", () => {
    expect(careCueOf(careAt(kst("09:00")))).toBeUndefined();
  });
});

describe("들어왔을 때의 인사", () => {
  const greetingsAfter = (now: Date, hours: number, rest: Partial<ICareContext> = {}) => careGreetingsOf(careAt(now, { history: [caredAt(hoursBefore(now, hours))], ...rest })).flat();

  it("밤새 자고 온 아침에만 잘 잤는지 묻는다", () => {
    expect(greetingsAfter(kst("08:30"), 10)).toContain("좋은 아침! 잘 잤어?");
    expect(greetingsAfter(kst("08:30"), 2)).not.toContain("좋은 아침! 잘 잤어?");
  });

  it("마지막으로 돌본 지 한 시간이 안 됐으면 또 왔다고 한다", () => {
    const now = kst("15:00");
    expect(careGreetingsOf(careAt(now, { history: [caredAt(hoursBefore(now, 5)), caredAt(hoursBefore(now, 0.5), "hug")] })).flat()).toContain("또 왔네? 헤헤");
  });

  it("기념일과 생일에는 그날 처음 왔을 때 먼저 말한다", () => {
    const now = kst("09:00");
    expect(greetingsAfter(now, 12, { fever: "100일" })).toContain("오늘이 우리 100일이래!");
    expect(greetingsAfter(now, 12, { fever: "서연 생일" })).toContain("서연아, 생일 축하해!");
    expect(greetingsAfter(now, 12, { fever: "도윤 생일" })).toContain("오늘 내 생일이야! 히히");
    expect(greetingsAfter(now, 2, { fever: "100일" })).not.toContain("오늘이 우리 100일이래!");
  });
});

describe("때와 날씨", () => {
  it.each([
    [/아침|잘 잤/, ["05:30", "06:30", "07:30", "08:30", "09:30", "10:30"]],
    [/점심/, ["11:30", "12:30", "13:30"]],
    [/오후|간식 먹기/, ["14:30", "15:30", "16:30", "17:30"]],
    [/저녁|하루 어땠어/, ["18:30", "19:30", "20:30"]],
    [/잘 자,|씻고|자기 전/, ["21:30", "22:30", "23:30"]],
    [/새벽|안 자/, ["00:30", "01:30", "02:30", "03:30", "04:30"]],
  ])("%s은 그 시간에만 나온다", (words, clocks) => {
    expect(HOURS.filter(clock => words.test(textAt(careAt(kst(clock)))))).toEqual(clocks);
  });

  it.each([
    ["rain", /맑다|햇살|별|노을|걷기|눈 온다|눈사람/],
    ["snow", /맑다|햇살|별|노을|걷기|비 온다|빗소리/],
    ["cloudy", /맑다|햇살|별이 보|노을|걷기|비 온다|눈 온다/],
    ["clear", /흐리|흐려|비 온다|눈 온다|구름/],
  ] as const)("%s일 때 어긋나는 날씨를 말하지 않는다", (kind, wrong) => {
    for (const clock of HOURS) for (const night of [false, true]) expect(textAt(careAt(kst(clock), { outside: weatherOf(kind, { night, golden: !night }) }))).not.toMatch(wrong);
  });

  it("해가 지면 햇살을 말하지 않고, 해 뜰 무렵을 노을이라고 하지 않는다", () => {
    expect(textAt(careAt(kst("19:30"), { outside: weatherOf("clear", { night: true }) }))).not.toMatch(/맑다|햇살|걷기/);
    expect(textAt(careAt(kst("06:30"), { outside: weatherOf("clear", { golden: true }) }))).not.toMatch(/노을/);
    expect(textAt(careAt(kst("18:30"), { outside: weatherOf("clear", { golden: true }) }))).toMatch(/노을/);
  });

  it("우산은 내가 있는 곳에 비가 올 때만 챙겨 준다", () => {
    const [rain, clear] = [weatherOf("rain"), weatherOf("clear")];
    expect(textAt(careAt(kst("12:30"), { outside: rain, myWeather: clear }))).not.toMatch(/우산/);
    expect(textAt(careAt(kst("12:30"), { outside: clear, myWeather: rain }))).toMatch(/우산/);
  });

  it("날씨를 모르면 날씨 이야기를 하지 않는다", () => {
    expect(textAt(careAt(kst("12:30"), { outside: null, myWeather: null }))).not.toMatch(/하늘|창밖에|우산/);
  });
});

describe("게이지가 낮을 때", () => {
  it("바라는 말과 다른 말을 번갈아 하고, 들뜬 말은 하지 않는다", () => {
    const context = careAt(kst("15:30"), { stats: HUNGRY });
    const wants = careTalkOf(context).flat();
    expect(wants).toContain("배고파…");
    const others = careTalkOf(context, ["배고파…"]).flat();
    expect(others).not.toContain("배고파…");
    expect(others).not.toContain("너만 보면 웃음이 나");
    expect(careTalkOf(context, ["배고파…", others[0]!]).flat()).toEqual(wants);
  });
});

describe("함께한 날", () => {
  it("오늘이 며칠째인지와 일주일 안의 기념일을 말한다", () => {
    const textOn = (day: string, fever?: string) => textAt(careAt(kst("15:30", day), { startedOn: "2026-12-01", fever }));
    expect(textOn("2027-03-07")).toContain("오늘로 우리 97일째야!");
    expect(textOn("2027-03-07")).toContain("3일 뒤면 우리 100일이야!");
    expect(textOn("2027-11-30")).toContain("내일이면 우리 1주년이야!");
    expect(textOn("2027-02-20")).not.toMatch(/뒤면|내일이면/);
    expect(textOn("2027-03-10", "100일")).not.toMatch(/일째야|뒤면/);
  });
});

describe("조사", () => {
  const named = (myName: string) => textAt(careAt(kst("15:30"), { myName }));

  it("닉네임의 받침에 맞게 부른다", () => {
    expect(named("서연")).toContain("서연아, 왔어?");
    expect(named("지수")).toContain("지수야~ 그냥 불러 봤어");
    expect(named("공주님")).toContain("공주님, 왔어?");
  });

  it("레벨을 읽는 소리에 맞게 붙인다", () => {
    expect(textAt(careAt(kst("15:30"), { level: 12 }))).toContain("벌써 12야!");
    expect(textAt(careAt(kst("15:30"), { level: 13 }))).toContain("벌써 13이야!");
  });

  it("닉네임이 너무 길면 부르지 않는다", () => {
    expect(named("세상에서제일귀엽고사랑스러운우리서연이")).not.toContain("세상에서");
  });
});

it("모든 말이 말풍선 한 줄에 들어간다", () => {
  const stats = [FULL, ...(["fullness", "energy", "happiness"] as const).flatMap(key => [{ ...FULL, [key]: 40 }, { ...FULL, [key]: 5 }]), { fullness: 0, energy: 0, happiness: 0 }];
  const all = new Set(MOODS.map(({ line }) => line));
  for (const day of ["2027-01-15", "2027-04-16", "2027-07-17", "2027-10-18"])
    for (const clock of ["02:30", "08:30", "12:30", "16:30", "19:30", "22:30"])
      for (const stat of stats)
        for (const kind of ["clear", "partly", "cloudy", "rain", "snow"] as const)
          for (const tempC of [-5, 18, 33]) {
            const now = kst(clock, day);
            const outside = weatherOf(kind, { tempC, night: clock < "06" || clock > "20", golden: clock > "19" });
            const care = careAt(now, { stats: stat, outside, myWeather: outside, level: 35, startedOn: "2020-01-20" });
            const mine = mineAt(now, { stats: stat, outside });
            const wants = ["배고파…", "졸려…", "심심해…"];
            for (const line of [careCueOf(care) ?? [], linesAt(care), ...wants.flatMap(want => [...careTalkOf(care, [want]), ...mineTalkOf(mine, [want])]), ...mineTalkOf(mine)].flat()) all.add(line);
          }
  expect(all.size).toBeGreaterThan(100);
  expect([...all].filter(line => line.length > MAX_LINE)).toEqual([]);
});

describe("내 캐릭터가 하는 말", () => {
  const now = kst("15:30");

  it("상대가 세 시간 안에 돌봐 줬으면 들어왔을 때 그 이야기를 한다", () => {
    const history = [caredAt(hoursBefore(now, 1)), caredAt(hoursBefore(now, 2), "walk"), caredAt(hoursBefore(now, 9), "sleep")];
    expect(mineGreetingsOf(mineAt(now, { history })).flat()).toEqual(["도윤이 밥 챙겨 줬어!", "도윤이랑 산책 다녀왔어!"]);
  });

  it("돌봐 준 지 오래돼서 시무룩하면 웃으며 맞지 않고 바라는 것을 말한다", () => {
    expect(mineGreetingsOf(mineAt(now)).flat()).toContain("나 보러 왔구나! 히히");
    expect(mineGreetingsOf(mineAt(now, { stats: HUNGRY })).flat()).toEqual(["배고파…", "도윤이 밥 주면 좋겠다~"]);
  });

  it("게이지가 모두 바닥나도 상대를 탓하거나 울지 않고 기다린다", () => {
    const lines = mineTalkOf(mineAt(now, { stats: { fullness: 0, energy: 0, happiness: 0 } })).flat();
    expect(lines).toContain("도윤이 언제 오려나~");
    expect(lines.join("\n")).not.toMatch(/안 돌봐|흑흑|삐졌/);
  });

  it("내가 고른 상태가 있으면 그 말만 한다", () => {
    const happy = moodInfoOf("happy")!;
    expect(mineTalkOf(mineAt(now, { mood: happy, stats: HUNGRY }))).toEqual([[happy.line]]);
  });
});

describe("pickLine", () => {
  it("묶음을 모두 말할 때까지 같은 말을 다시 하지 않는다", () => {
    const groups = [["가", "나"], ["다"], ["라", "마", "바"]];
    const said: string[] = [];
    for (let i = 0; i < 6; i += 1) said.push(pickLine(groups, said)!);
    expect([...said].sort()).toEqual(["가", "나", "다", "라", "마", "바"]);
  });

  it("모두 말했으면 가장 오래전에 한 말을 해서 연달아 같은 말을 하지 않는다", () => {
    expect(pickLine([["가", "나"], ["다"]], ["나", "가", "다"])).toBe("나");
    expect(pickLine([["가"]], ["가"])).toBe("가");
  });

  it("말이 많은 묶음만 나오지 않게 묶음부터 고른다", () => {
    expect(pickLine([["가"], ["나", "다", "라", "마", "바"]], [], () => 0.49)).toBe("가");
  });

  it("할 말이 없으면 하지 않는다", () => {
    expect(pickLine([], [])).toBeUndefined();
  });
});
