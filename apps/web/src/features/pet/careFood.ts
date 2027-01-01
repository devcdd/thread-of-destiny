import { heldArt, type IHeldArt } from "./heldProp";

/**
 * 돌보기에서 손에 쥐여 주는 밥과 간식. 상점에서 파는 물건과 만나기의 음식(items.js)은 멀리서 보이게 굵은 선으로 그려 둔 것이라,
 * 얼굴 가까이 크게 드는 여기서는 캐릭터와 같은 가는 선으로 따로 그린다. 좌표는 캐릭터 그림판의 크기다.
 * 두 손으로 드는 것은 음식의 가운데가, 한 손으로 드는 것은 손이 쥔 데가 (0, 0)이고 위쪽부터 베어 먹는다
 */

const face = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const shade = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const line = (d: string, width = 0.5, color = "") => `<path d="${d}" fill="none" stroke-width="${width}"${color && ` stroke="${color}"`}/>`;
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${r * 2} 0a${r} ${r} 0 1 1 ${-r * 2} 0Z`;
const dots = (points: readonly (readonly [number, number])[], r: number, fill: string) => points.map(([x, y]) => shade(circle(x, y, r), fill)).join("");

/** 두 손으로 감싸 들기, 한 손으로 들기, 그릇을 받치고 떠먹기 */
type THold = "both" | "one" | "bowl";

export interface IFood {
  hold: THold;
  /** 먹은 입의 수에 맞는 그림. 마지막은 다 먹고 손에 남은 것이고, 남는 것이 없으면 비운다 */
  stages: readonly (IHeldArt | undefined)[];
  /** 한 입 먹을 때 입에 닿는 높이. 쥔 데에서 잰다 */
  tops: readonly number[];
  /** 그릇에서 떠서 입에 넣는 숟가락이나 젓가락. 빈 것과 뜬 것이다 */
  tool?: readonly [empty: IHeldArt, full: IHeldArt];
  crumb?: string;
}

interface IWhole {
  hold: "both" | "one";
  /** 음식의 둘레. 베어 문 자국이 이 밖으로 나가지 않는다 */
  outline: string;
  body: string;
  /** 베어 문 자리에 보이는 속 */
  inside: string;
  top: number;
  /** 첫 입과 둘째 입이 지나간 높이 */
  cuts: readonly [number, number];
  /** 다 먹어도 손에 남는 막대나 뼈. 음식보다 뒤에 그린다 */
  stick?: string;
  crumb?: string;
}

/** 이빨 자국이 난 선. 왼쪽에서 오른쪽으로 간다 */
const teeth = (y: number) => `M-25 ${y - 1.5}a5 3.6 0 0 0 10 0.8a5 4.2 0 0 0 10 0.7a5 4.4 0 0 0 10 0a5 4.2 0 0 0 10 -0.7a5 3.6 0 0 0 10 -0.8`;

const eaten = (name: string, { hold, outline, body, inside, top, cuts, stick = "", crumb }: IWhole): IFood => {
  const bitten = (y: number, index: number) => {
    const [left, edge] = [`${name}-left-${index}`, `${name}-edge-${index}`];
    return heldArt(
      left,
      `<clipPath id="${left}"><path d="${teeth(y)} V40 H-25 Z"/></clipPath><clipPath id="${edge}"><path d="${outline}"/></clipPath>` +
        `${stick}<g clip-path="url(#${left})">${body}<g clip-path="url(#${edge})">${line(teeth(y), 5, inside)}</g></g><g clip-path="url(#${edge})">${line(teeth(y), 0.66)}</g>`,
    );
  };
  return {
    hold,
    stages: [heldArt(name, stick + body), ...cuts.map(bitten), stick ? heldArt(`${name}-stick`, stick) : undefined],
    tops: [top, ...cuts],
    crumb,
  };
};

const STICK = face("M-0.9 7 V-20 a0.9 0.9 0 0 1 1.8 0 V7 a0.9 0.9 0 0 1 -1.8 0 Z", "#ecc894");

const ONIGIRI = "M0 -14 C5 -14 15 5.5 15 9.5 C15 14 -15 14 -15 9.5 C-15 5.5 -5 -14 0 -14 Z";
const BURGER = "M-14.5 -2.5 C-14.5 -17 14.5 -17 14.5 -2.5 L15.5 0.5 L14.5 7 C14.5 12 9 12.4 0 12.4 C-9 12.4 -14.5 12 -14.5 7 L-15.5 0.5 Z";
const SANDWICH = "M0 -14 L15 11 C15.6 12 15 13 14 13 H-14 C-15 13 -15.6 12 -15 11 Z";
const DUMPLING = "M-15.5 7 C-16 -5 -8 -10.5 0 -10.5 C8 -10.5 16 -5 15.5 7 C9 10.5 -9 10.5 -15.5 7 Z";
const DRUMSTICK = "M0 -33 C8 -33 11 -25 10.5 -19 C10 -12 4.5 -9 2.4 -5 H-2.4 C-4.5 -9 -10 -12 -10.5 -19 C-11 -25 -8 -33 0 -33 Z";
const PIZZA = "M0 -31 C3.5 -23 9 -10 12.5 -1 C12 3.4 7 5 0 5 C-7 5 -12 3.4 -12.5 -1 C-9 -10 -3.5 -23 0 -31 Z";
const TTEOK = "M-5.4 -33 h10.8 a3.6 3.6 0 0 1 0 8 a3.6 3.6 0 0 1 0 8 a3.6 3.6 0 0 1 0 8 h-10.8 a3.6 3.6 0 0 1 0 -8 a3.6 3.6 0 0 1 0 -8 a3.6 3.6 0 0 1 0 -8 Z";
const FISH = "M0 -17 C7.5 -15 10.5 -8 9.6 -1 C9 4 6 7.4 4.4 9 L10.4 15.6 C6 17.4 3 16.6 0 14.8 C-3 16.6 -6 17.4 -10.4 15.6 L-4.4 9 C-6 7.4 -9 4 -9.6 -1 C-10.5 -8 -7.5 -15 0 -17 Z";
const CUPCAKE = "M-10.5 -12 C-13.5 -17 -9.5 -20.5 -6.5 -20.5 C-6.5 -25.5 -2 -28.5 1 -29 C0.4 -26.5 6.5 -25.5 6 -20.8 C10.5 -20.5 13.5 -16.5 10.5 -12 L8.4 2 H-8.4 Z";
const STRAWBERRY = "M0 -27 C4 -26 11 -15.5 10.6 -8.5 C10.2 -3.4 5 -2 0 -2 C-5 -2 -10.2 -3.4 -10.6 -8.5 C-11 -15.5 -4 -26 0 -27 Z";
const CHOCOLATE = "M-9.5 -28 H9.5 V5 H-9.5 Z";
const ICEPOP = "M-8.5 -6 V-25 C-8.5 -35 8.5 -35 8.5 -25 V-6 C8.5 -4.6 7.6 -4 6.6 -4 H-6.6 C-7.6 -4 -8.5 -4.6 -8.5 -6 Z";

const LICKED = [12, 10.4, 7.6] as const;
const lollipop = (r: number, index: number) => {
  const k = r / 12;
  return heldArt(
    `lollipop-${index}`,
    STICK +
      `<g transform="translate(0 -24) scale(${k})" stroke-width="${0.66 / k}">${face(circle(0, 0, 12), "#fff7f0")}${shade("M10.6 -5.6 A12 12 0 0 1 -8 9 C0 10 8.6 6 10.6 -5.6 Z", "#f1ddd6")}${line("M0 0 C2 -3.4 6.4 -0.8 4.6 3.2 C2 8 -6.6 6.4 -7.2 -0.6 C-7.4 -8 3.4 -11.4 8.6 -5.6", 2.6, "#e8695a")}</g>`,
  );
};

const bowl = (name: string, fill: string, shadeFill: string, contents: readonly string[], tool: readonly [string, string]): IFood => {
  const dish = face("M-15.5 -12 H15.5 C15.5 -3 9.6 3 4.6 3.6 V5.6 H-4.6 V3.6 C-9.6 3 -15.5 -3 -15.5 -12 Z", fill) + shade("M14.9 -8 C13.4 -1.4 8.6 2.9 4.6 3.4 H-4.6 C-6.6 3.1 -8.8 2 -10.8 0.2 C-2 2 9.6 0.4 14.9 -8 Z", shadeFill);
  return {
    hold: "bowl",
    stages: contents.map((content, index) => heldArt(`${name}-${index}`, content + dish)),
    tops: [0, 0, 0],
    tool: [heldArt(`${name}-tool`, tool[0]), heldArt(`${name}-tool-full`, tool[0] + tool[1])],
  };
};
// 먹는 쪽 끝이 (0, 0)에서 위로 뻗고, 손은 아래쪽을 쥔다.
const CHOPSTICKS = face("M-2.2 7 L-1.4 -20 L-0.5 -20 L-0.5 7 Z", "#b9825a") + face("M1 7 L0.5 -20 L1.4 -20 L2.8 7 Z", "#b9825a");
const SPOON = face("M-0.9 7 V-12 C-4 -13 -4.4 -20 0 -20.4 C4.4 -20 4 -13 0.9 -12 V7 Z", "#e6e2e4");

const mound = (height: number, fill: string, dark: string) => face(`M-13.6 -11.5 C-12 ${-11.5 - height * 1.3} 12 ${-11.5 - height * 1.3} 13.6 -11.5 Z`, fill) + shade(`M13 -11.8 C11 ${-11.5 - height * 0.95} 5 ${-11.5 - height * 1.1} 2 ${-11.5 - height * 0.9} C7 ${-11.5 - height * 0.6} 7 -12.6 5 -11.8 Z`, dark);
const STRANDS = "M-9 -13 C-8 -17 -4 -17 -3 -13 M-4 -13 C-3 -18 2 -18 3 -13 M2 -13 C3 -17 8 -17 9 -13";

export const CARE_FOODS: Record<string, IFood> = {
  onigiri: eaten("onigiri", {
    hold: "both",
    outline: ONIGIRI,
    body: face(ONIGIRI, "#fffdf8") + shade("M14.9 8.6 C15.4 13.9 -14.4 14 -15 9.9 C-6 12 8 11.6 11.4 1.4 C13.4 4.8 14.8 7.4 14.9 8.6 Z", "#e9e0da") + face("M-6.6 2.4 H6.6 V12.6 C2 13 -2 13 -6.6 12.6 Z", "#4b574c") + shade("M3.6 2.6 H6.4 V12.4 H3.6 Z", "#39443b"),
    inside: "#f6b9a0",
    top: -14,
    cuts: [-5.5, 3.5],
    crumb: "#ffffff",
  }),
  gimbap: eaten("gimbap", {
    hold: "both",
    outline: circle(0, 0, 12.5),
    body: face(circle(0, 0, 12.5), "#435046") + face(circle(0, 0, 10), "#fffdf8") + shade(circle(-3.6, -2.4, 3.2), "#f6cf5f") + shade(circle(3.2, -3.6, 2.9), "#7fb07a") + shade(circle(3.4, 3, 3.1), "#e8806a") + shade(circle(-2.8, 4, 2.6), "#f0a46e"),
    inside: "#f3ebe2",
    top: -12.5,
    cuts: [-5, 3.5],
    crumb: "#ffffff",
  }),
  burger: eaten("burger", {
    hold: "both",
    outline: BURGER,
    body:
      face("M-14 4.5 H14 C14.6 12 9 12.4 0 12.4 C-9 12.4 -14.6 12 -14 4.5 Z", "#e2a866") +
      face("M-14.6 0.5 H14.6 C15.4 5.6 14 6.2 0 6.2 C-14 6.2 -15.4 5.6 -14.6 0.5 Z", "#8a5a40") +
      face("M-15.6 -1.6 q3.9 4.8 7.8 0.6 q3.9 4.4 7.8 0.2 q3.9 4.2 7.8 -0.2 q4 4 7.8 -0.6 V-3 H-15.6 Z", "#8cbf7f") +
      face("M-14.5 -2.5 C-14.5 -17 14.5 -17 14.5 -2.5 Z", "#eab473") +
      shade("M14 -3 C13.8 -9.6 8.4 -12.6 4 -13 C9 -9.6 9 -5 7 -3 Z", "#d3965a") +
      line("M-7 -8.4 l1.6 -1 M-2 -10.8 l1.8 0 M3 -8 l1.6 0.8 M-4 -6 l1.6 0", 0.9, "#fff3dc"),
    inside: "#f4d9ab",
    top: -13.4,
    cuts: [-5, 3.5],
    crumb: "#e2b07a",
  }),
  pizza: eaten("pizza", {
    hold: "one",
    outline: PIZZA,
    body: face(PIZZA, "#f8d878") + shade("M0 -31 C3.5 -23 9 -10 12.5 -1 L8 0 C6 -10 3 -22 0 -31 Z", "#e9bf5d") + face("M-13 -2.4 C-8 0.4 8 0.4 13 -2.4 C14.4 3 8 5.6 0 5.6 C-8 5.6 -14.4 3 -13 -2.4 Z", "#dca065") + face(circle(-2.4, -9, 3), "#e07a66") + face(circle(3.6, -14, 2.6), "#e07a66") + face(circle(-0.4, -20, 2.2), "#e07a66"),
    inside: "#fff0c4",
    top: -31,
    cuts: [-20, -9],
    crumb: "#f6cf5f",
  }),
  sandwich: eaten("sandwich", {
    hold: "both",
    outline: SANDWICH,
    body: face(SANDWICH, "#fbf1de") + shade("M0 -14 L15 11 C15.6 12 15 13 14 13 H9 C10 6 5 -5 0 -14 Z", "#ecdcc2") + face("M-10.4 3.4 H10.4 L12.4 6.8 H-12.4 Z", "#8cbf7f") + face("M-8.2 -0.4 H8.2 L10.4 3.4 H-10.4 Z", "#f0a9a0") + face("M-6.4 -3.4 H6.4 L8.2 -0.4 H-8.2 Z", "#f6cf5f"),
    inside: "#fff8ea",
    top: -14,
    cuts: [-5, 4],
    crumb: "#f0d0a0",
  }),
  drumstick: eaten("drumstick", {
    hold: "one",
    outline: DRUMSTICK,
    body: face(DRUMSTICK, "#d1905a") + shade("M3 -32.4 C9 -31 11 -24.6 10.5 -19 C10 -12 4.5 -9 2.4 -5 H0 C2 -12 8 -18 3 -32.4 Z", "#b57546") + line("M-5.6 -24 q1.4 -3.4 4.4 -4 M-6.6 -18 q0.4 -1.4 1.2 -2.4", 0.8, "#eabd8c"),
    inside: "#f7dcc0",
    top: -33,
    cuts: [-25, -15],
    stick: face("M-1.5 -22 H1.5 V3 C4.6 1.6 5.6 5.6 2.6 6.4 C2.4 9.4 -2.4 9.4 -2.6 6.4 C-5.6 5.6 -4.6 1.6 -1.5 3 Z", "#fffaf0"),
    crumb: "#e2b07a",
  }),
  dumpling: eaten("dumpling", {
    hold: "both",
    outline: DUMPLING,
    body: face(DUMPLING, "#fdf6ea") + shade("M15.4 6.8 C9 10.5 -9 10.5 -15.5 7 C-4 8 9 6.6 12 -4.6 C14.6 -1.6 15.8 2.6 15.4 6.8 Z", "#e8dccd") + line("M-9 -7.6 q1.6 3 0.6 6 M-4.6 -9.8 q1.4 3.4 0.6 6.4 M0 -10.4 v6.6 M4.6 -9.8 q-1.4 3.4 -0.6 6.4 M9 -7.6 q-1.6 3 -0.6 6", 0.5),
    inside: "#dba98a",
    top: -10.5,
    cuts: [-4, 2.5],
    crumb: "#ffffff",
  }),
  tteok: eaten("tteok", {
    hold: "one",
    outline: TTEOK,
    body: [-29, -21, -13].map(y => face(`M-5.4 ${y - 4} h10.8 a4 4 0 0 1 0 8 h-10.8 a4 4 0 0 1 0 -8 Z`, "#e58468") + shade(`M6 ${y - 3.9} a4 4 0 0 1 -0.6 7.9 h-10.8 C2 ${y + 2.6} 6 ${y} 6 ${y - 3.9} Z`, "#c9664f")).join("") + dots([[-3, -30], [2, -28.4], [-2, -21.6], [1.6, -14]], 0.6, "#fff3dc"),
    inside: "#fff6ec",
    top: -33,
    cuts: [-25, -17],
    stick: STICK.replaceAll("-20", "-33.5"),
    crumb: "#e8695a",
  }),
  ricebowl: bowl("ricebowl", "#9dbde4", "#7f9fca", [mound(9, "#fffdf8", "#e9e0da"), mound(6, "#fffdf8", "#e9e0da"), mound(3, "#fffdf8", "#e9e0da"), ""], [CHOPSTICKS, face("M-4.4 -19 C-5 -24.4 4.8 -25 4.6 -19.4 C4.6 -16.4 -4 -16 -4.4 -19 Z", "#fffdf8")]),
  noodles: bowl(
    "noodles",
    "#f7f1e8",
    "#e2d6c8",
    [mound(6, "#f3dc9a", "#e0c07a") + line(STRANDS, 0.7, "#cf9f55"), mound(4.4, "#f3dc9a", "#e0c07a") + line(STRANDS, 0.7, "#cf9f55"), mound(2.4, "#f3dc9a", "#e0c07a"), ""],
    [CHOPSTICKS, face("M-3.4 -20.6 C-1.6 -22 1.6 -22 3.4 -20.6 C4.4 -15 3 -9.6 3.4 -5.4 C2.4 -3.8 1.4 -3.8 0.6 -5.2 C-0.4 -3.6 -1.6 -3.6 -2.4 -5.4 C-3.6 -4 -4 -5 -3.8 -7 C-3.4 -11 -4.4 -16 -3.4 -20.6 Z", "#f3dc9a") + line("M-1.4 -20 C-2 -14 -1 -10 -1.6 -6 M1.2 -20 C1.8 -14 0.6 -10 1 -6", 0.5, "#cf9f55")],
  ),
  pudding: bowl(
    "pudding",
    "#fbf4ee",
    "#e6d9d2",
    [14, 9.5, 5].map(height => face(`M-9.6 -11.6 L-7.6 ${-11.6 - height} C-4 ${-13.8 - height} 4 ${-13.8 - height} 7.6 ${-11.6 - height} L9.6 -11.6 Z`, "#f8d878") + shade(`M9.4 -11.8 L7.6 ${-11.6 - height} H3.6 L4.4 -11.8 Z`, "#e6ba58") + face(`M-7.9 ${-9.8 - height} C-7.6 ${-14.6 - height} 7.6 ${-14.6 - height} 7.9 ${-9.8 - height} C5 ${-7.6 - height} 3 ${-10 - height} 0.6 ${-8.2 - height} C-2 ${-6.8 - height} -4 ${-10 - height} -7.9 ${-9.8 - height} Z`, "#b0714a")).concat(""),
    [SPOON, face("M-3.6 -17 C-4 -22.4 4 -22.6 3.6 -17 C2.4 -15.4 -2.4 -15.4 -3.6 -17 Z", "#f8d878")],
  ),
  donut: eaten("donut", {
    hold: "both",
    outline: circle(0, 0, 13),
    body: face(circle(0, 0, 13), "#eabd80") + shade("M12.4 -3.6 A13 13 0 0 1 -11.6 6 C-2 10.6 9.6 8.6 12.4 -3.6 Z", "#d29f62") + face("M-11.6 -1 C-12.4 -14.6 12.4 -14.6 11.6 -1 C9.6 3.4 6.6 0 4 3.4 C1.6 6.4 -1.6 2.4 -4.6 4.6 C-8 6.4 -10.6 2.6 -11.6 -1 Z", "#f6b3c3") + face(circle(0, -1, 3.6), "#fbeee0") + [["-7 -5.6 l1.6 1", "#ffffff"], ["-2 -8.4 l1.8 -0.4", "#9dbde4"], ["5 -7 l1.2 1.4", "#ffffff"], ["7.4 -1.6 l0.2 -1.8", "#f6cf5f"], ["-6.6 0.8 l1.6 0.6", "#f6cf5f"]].map(([d, color]) => line(`M${d}`, 1.1, color)).join(""),
    inside: "#f9e3bd",
    top: -13,
    cuts: [-5, 4],
    crumb: "#f7b2c4",
  }),
  lollipop: { hold: "one", stages: [...LICKED.map(lollipop), heldArt("lollipop-stick", STICK)], tops: LICKED.map(r => -24 - r) },
  fishbread: eaten("fishbread", {
    hold: "both",
    outline: FISH,
    body: face(FISH, "#dfa560") + shade("M1 -17 C7.5 -15 10.5 -8 9.6 -1 C9 4 6 7.4 4.4 9 L10.4 15.6 C7.6 16.8 5 17 3 16 C3 10 9 -2 1 -17 Z", "#c48848") + line("M-8.6 -7.4 q8.6 5 17.4 0 M-4.6 -1.6 q2.2 2.4 4.6 0 q2.4 2.4 4.6 0 M-2.4 3 q2.4 2.4 4.8 0 M-5.6 12.6 L-4 14.8 M0 11.4 V14 M5.6 12.6 L4 14.8", 0.7, "#9a6636") + shade(circle(-4.6, -11, 1.1), "#5b4038") + shade(circle(4.6, -11, 1.1), "#5b4038"),
    inside: "#8a4c44",
    top: -17,
    cuts: [-7, 3],
    crumb: "#e2b07a",
  }),
  cookie: eaten("cookie", {
    hold: "both",
    outline: circle(0, 0, 12.5),
    body: face(circle(0, 0, 12.5), "#dfae78") + shade("M11.9 -3.6 A12.5 12.5 0 0 1 -11 6 C-1 10 9 7.6 11.9 -3.6 Z", "#c6905c") + dots([[-5, -5], [3.6, -7], [6, 0.6], [-1, 1], [-7, 3.4], [2.6, 6.4]], 1.9, "#6b4636"),
    inside: "#f2d3a4",
    top: -12.5,
    cuts: [-4.5, 3.5],
    crumb: "#e2b07a",
  }),
  cupcake: eaten("cupcake", {
    hold: "one",
    outline: CUPCAKE,
    body: face(CUPCAKE, "#f6b3c3") + shade("M6 -20.8 C10.5 -20.5 13.5 -16.5 10.5 -12 H3 C7 -14 8 -17 6 -20.8 Z", "#de92a6") + line("M-6.5 -20.5 C-3 -18 3 -18 6 -20.8", 0.5) + face(circle(0.6, -29.6, 2.6), "#e07a66") + face("M-10.6 -12 H10.6 L8.4 2 H-8.4 Z", "#9dbde4") + shade("M10.6 -12 L8.4 2 H3.4 L4.6 -12 Z", "#7f9fca") + line("M-5.4 -11 L-4.4 1.4 M0 -11 V1.4 M5.4 -11 L4.4 1.4", 0.5),
    inside: "#fbe3c0",
    top: -32,
    cuts: [-22, -12],
    crumb: "#f7b2c4",
  }),
  candy: eaten("candy", {
    hold: "both",
    outline: "M-9 0 C-9 -9 9 -9 9 0 C9 9 -9 9 -9 0 Z M-8.4 -2 L-17 -7 V7 L-8.4 2 Z M8.4 -2 L17 -7 V7 L8.4 2 Z",
    body: face("M-8 -2 L-17 -7.4 C-15.4 -3 -15.4 3 -17 7.4 L-8 2 Z", "#f6b3c3") + face("M8 -2 L17 -7.4 C15.4 -3 15.4 3 17 7.4 L8 2 Z", "#f6b3c3") + face("M-10 0 C-10 -11.4 10 -11.4 10 0 C10 11.4 -10 11.4 -10 0 Z", "#f093aa") + shade("M9.8 -1.6 C10.4 11.2 -7 11 -9.4 3 C-2 7.4 8 6 9.8 -1.6 Z", "#d87790") + line("M-5 -7 C-2.4 -3 -2.4 3 -5 7 M1.4 -8.4 C3.6 -3 3.6 3 1.4 8.4", 1.6, "#fff3ee"),
    inside: "#fbd3dc",
    top: -8.6,
    cuts: [-3, 2.5],
  }),
  strawberry: eaten("strawberry", {
    hold: "one",
    outline: STRAWBERRY,
    body: face(STRAWBERRY, "#e5735f") + shade("M3 -25 C7 -21 11 -13.6 10.6 -8.5 C10.2 -3.4 5 -2 0 -2 C6 -6 8 -14 3 -25 Z", "#c95a4c") + dots([[-1, -20], [-5, -13], [3.4, -14.6], [-1, -8.6], [6.4, -8], [-7, -7]], 0.8, "#fbe0a0") + face("M-9 -4.6 C-6 -6 -4 -4 -2.6 -5.6 C-1 -4 1 -4 2.6 -5.6 C4 -4 6 -6 9 -4.6 C7 0 3 0.4 1 0 V5 H-1 V0 C-3 0.4 -7 0 -9 -4.6 Z", "#8cbf7f"),
    inside: "#fbd0c4",
    top: -27,
    cuts: [-18.5, -11],
    crumb: "#e8695a",
  }),
  chocolate: eaten("chocolate", {
    hold: "one",
    outline: CHOCOLATE,
    body: face("M-9.5 -28 H9.5 V-4 H-9.5 Z", "#8a5a42") + shade("M5.6 -27.8 H9.3 V-4 H5.6 Z", "#70452f") + line("M0 -28 V-6 M-9.5 -20 H9.5 M-9.5 -12 H9.5", 0.6) + face("M-10.4 -7 L-6 -5.4 L-2 -7 L2 -5.4 L6 -7 L10.4 -5.6 V5 H-10.4 Z", "#e07a66") + shade("M6 -6.8 L10.2 -5.4 V4.8 H6 Z", "#c35f4e"),
    inside: "#a87458",
    top: -28,
    cuts: [-20, -12],
    crumb: "#7a4a32",
  }),
  icepop: eaten("icepop", {
    hold: "one",
    outline: ICEPOP,
    body: face(ICEPOP, "#a9d6a4") + shade("M4 -31.6 C7 -30.6 8.5 -28.4 8.5 -25 V-6 C8.5 -4.6 7.6 -4 6.6 -4 H2 C5 -10 5.6 -22 4 -31.6 Z", "#86bb86") + line("M-3.4 -26 V-11 M1.4 -26 V-11", 1.4, "#dff0d8"),
    inside: "#e2f4dc",
    top: -32.6,
    cuts: [-23, -14],
    stick: STICK,
  }),
};

/** 사랑해에서 가슴에서 꺼내 건네는 하트 */
export const LOVE_HEART = heldArt(
  "love-heart",
  face("M0 12.5 C-9 6 -15.5 -0.5 -14.6 -6.8 C-13.8 -12.6 -5 -14.4 0 -6.4 C5 -14.4 13.8 -12.6 14.6 -6.8 C15.5 -0.5 9 6 0 12.5 Z", "#ea7768") + shade("M14.5 -7.4 C15.6 -0.5 9 6 0 12.5 C-2.4 10.8 -4.6 9.1 -6.6 7.4 C4 5.6 11.6 0.6 11.4 -10.8 C13 -10 14.3 -8.8 14.5 -7.4 Z", "#cf5d52"),
);

/** 노래를 들으며 흔드는 응원봉 */
export const LIGHT_STICK = heldArt(
  "light-stick",
  face("M-2.1 7 V-9 H2.1 V7 Z", "#f4efe9") + shade("M0.7 7 V-9 H2 V7 Z", "#d8ccc8") + face("M-3.4 -8.4 H3.4 V-11.4 H-3.4 Z", "#f093aa") + face(circle(0, -19.4, 8.6), "#ffe9a6") + face("M0 -14.6 C-4 -17.4 -6 -20 -5.4 -22.2 C-4.8 -24.4 -1.6 -24.6 0 -22 C1.6 -24.6 4.8 -24.4 5.4 -22.2 C6 -20 4 -17.4 0 -14.6 Z", "#ffb76b"),
);

/** 휘어진 손가락이나 팔의 둘레. 가운데 선은 from에서 by 쪽으로 휘어 to로 가고, 굵기는 두 끝의 반지름이다 */
const tube = ([fromX, fromY]: TSpot, [byX, byY]: TSpot, [toX, toY]: TSpot, start: number, end: number, isOpen = false) => {
  const sides: [string[], string[]] = [[], []];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const at = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
    const [dx, dy] = [(1 - t) * (byX - fromX) + t * (toX - byX), (1 - t) * (byY - fromY) + t * (toY - byY)];
    const k = (start + (end - start) * t) / Math.hypot(dx, dy);
    const [x, y] = [at(fromX, byX, toX), at(fromY, byY, toY)];
    sides[0].push(`${(x + dy * k).toFixed(2)} ${(y - dx * k).toFixed(2)}`);
    sides[1].unshift(`${(x - dy * k).toFixed(2)} ${(y + dx * k).toFixed(2)}`);
  }
  return `M${sides[0].join(" L")} A${end} ${end} 0 0 1 ${sides[1].join(" L")}${isOpen ? "" : ` A${start} ${start} 0 0 1 ${sides[0][0]}`}`;
};
type TSpot = readonly [x: number, y: number];

const [PALM_SKIN, PALM_SHADE] = ["#ffe3cf", "#efc3ac"];
/** 쓰다듬는 사람의 손. 오른쪽 위에서 내려와 정수리를 덮는다. 머리에 닿는 데가 (0, 0)이고, 손등이 보이고 손가락은 머리를 따라 휜다 */
export const PAT_HAND = heldArt(
  "pat-hand",
  face(tube([13, -7], [22, -13], [30, -25], 5.4, 6.2, true), PALM_SKIN) +
    face(tube([-4, -7.4], [-14, -8], [-20.4, -0.6], 3, 2.5), PALM_SKIN) +
    face(tube([-2, -5], [-13, -6], [-20, 3.4], 3.1, 2.6), PALM_SKIN) +
    face("M15.6 -12.6 C8 -15.6 -1 -13.4 -6 -9.4 C-9 -6.4 -7 1 -2 2.2 C4 3.6 11 2 15.4 -1.6 Z", PALM_SKIN) +
    shade("M-5 -0.4 C-4 1.6 -3 2 -2 2.2 C4 3.6 11 2 15.4 -1.6 L17 -4.6 C11 -0.6 2 0.6 -5 -0.4 Z", PALM_SHADE) +
    face(tube([1, -2], [-9.6, -3.4], [-16.6, 6.4], 3.2, 2.6), PALM_SKIN) +
    shade("M-0.6 1.2 C-7 0.6 -11 3.4 -14.4 8 C-10.6 5 -6.6 2.6 -0.6 2.4 Z", PALM_SHADE) +
    face(tube([8, 0], [2, 4.4], [-4.6, 5.6], 3.3, 2.5), PALM_SKIN) +
    line("M-6 -9 C-5 -8.4 -4.4 -7.6 -4.2 -6.6 M-3.6 -6 C-2.6 -5.4 -2 -4.6 -2 -3.6", 0.5) +
    face("M20.6 -23.6 C25 -22.8 32.4 -18 34.6 -13.6 L45.6 -28.4 C43 -33.6 36.6 -38 31 -38.6 Z", "#9dbde4") +
    shade("M34.6 -13.6 L45.6 -28.4 C44.6 -30.4 43 -32.2 41 -33.8 L30.6 -17.8 C32.4 -16.4 33.8 -15 34.6 -13.6 Z", "#7f9fca") +
    face("M18.6 -22 C24.6 -21.4 32.6 -16.4 35.2 -11.4 L38.2 -15.2 C35.4 -20.4 27.6 -25.6 21.4 -26 Z", "#fffaf0"),
);
