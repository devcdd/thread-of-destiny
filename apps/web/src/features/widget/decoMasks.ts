// 달력 꾸미기의 무늬를 iOS 캘린더 위젯에 넘길 틀이다. 색은 위젯이 입혀서 여기서는 진하기만 투명도로 그린다.
// decos.ts의 무늬는 CSS라 그림으로 뜰 수 없다. 그쪽 무늬를 더하거나 고치면 여기도 같이 고치고 widgetAssets.tsx의 ASSETS_VERSION을 올린다.

export interface IDecoMask {
  /** 위젯이 찾는 그림 이름. 끝의 수는 꾸미기의 불투명도에 곱할 비율(%)이다 */
  name: string;
  width: number;
  height: number;
  svg: string;
}

// 3배 화면에 맞춘 px이다. 테이프는 높이 9pt를 채우고 가로로만 이어 붙인다.
const TAPE_HEIGHT = 27;

const rect = (x: number, y: number, width: number, height: number, alpha: number) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill-opacity="${alpha}"/>`;

/** 바탕 16% 위에 겹쳐서 alpha만큼 진해 보이게 하는 투명도 */
const over16 = (alpha: number) => 1 - (1 - alpha) / (1 - 0.16);

const tape = (id: string, width: number, draw: string, base = 0.16) => ({ name: `deco-tape-${id}-100`, width, height: TAPE_HEIGHT, body: rect(0, 0, width, TAPE_HEIGHT, base) + draw });

const fill = (id: string, scale: number, size: number, body: string) => ({ name: `deco-fill-${id}-${scale}`, width: size, height: size, body });

const slashAt = (x: number) => `<path d="M${x} 27h10l12.6 -27h-10z" fill-opacity="${over16(0.45)}"/>`;

const hatchAt = (x: number, width: number) => `<path d="M${x} 38h${width}l38 -38h${-width}z"/>`;

const DOT_HOLES = [-0.5, 13.5, 27.5].map(y => `<circle cx="7" cy="${y}" r="3.6" fill="#000"/>`).join("");

const MASKS = [
  tape("check", 18, rect(0, 0, 9, TAPE_HEIGHT, 0.4) + rect(0, 0, 18, 9, 0.4) + rect(0, 18, 18, 9, 0.4)),
  tape("slash", 20, [-20, 0, 20].map(slashAt).join("")),
  { ...tape("dot", 14, ""), body: `<mask id="m"><rect width="14" height="27" fill="#fff"/>${DOT_HOLES}</mask><rect width="14" height="27" fill-opacity="0.5" mask="url(#m)"/>` },
  tape("stripe", 14, rect(0, 0, 5, TAPE_HEIGHT, over16(0.45))),
  tape("grid", 11, rect(0, 0, 3, TAPE_HEIGHT, over16(0.65)) + [0, 11, 22].map(y => rect(3, y, 8, 3, over16(0.65))).join("")),
  tape("solid", 9, "", 0.5),
  // 위젯에서는 테이프가 숫자 뒤로 지나가서, 실이 가운데 있으면 취소선처럼 보인다.
  tape("thread", 33, rect(0, 21, 21, 6, 1)),
  fill("solid", 100, 9, rect(0, 0, 9, 9, 1)),
  fill("grid", 200, 27, rect(0, 0, 3, 27, 1) + rect(3, 0, 24, 3, 1)),
  fill("dot", 40, 33, rect(0, 0, 33, 33, 1)),
  fill("dot", 250, 33, `<circle cx="16.5" cy="16.5" r="5.4"/>`),
  fill("hatch", 50, 38, hatchAt(-29.5, 29.5) + hatchAt(8.5, 29.5)),
  fill("hatch", 180, 38, hatchAt(-38, 8.5) + hatchAt(0, 8.5)),
];

export const DECO_MASKS: IDecoMask[] = MASKS.map(({ name, width, height, body }) => ({
  name,
  width,
  height,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
}));
