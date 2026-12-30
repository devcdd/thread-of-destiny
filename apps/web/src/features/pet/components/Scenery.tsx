import type { ReactNode } from "react";
import { ZONE_FURNITURE_ART } from "./furnitureArt";
import { OBJET_ART } from "./objetArt";
import { FURNITURE_ZONES, WALLS, type IHome, type TFloorMaterial, type TFurnitureZone } from "@/features/pet/home";

/** 그림 바깥으로 더 그리는 폭. 연인 키우기 화면 최대 폭(max-w-3xl)에 방을 가장 작게 그린 때와 방 최대 높이까지 덮는다 */
const BLEED_X = 460;
export const BLEED_Y = 160;
export const LEFT = -BLEED_X;
export const RIGHT = 360 + BLEED_X;

// 자리마다 가구가 다 들어오는 만큼만 보인다. 가로세로 비율은 방 전체 그림과 같다.
const ZONE_CROPS: Record<TFurnitureZone, readonly [number, number, number, number]> = {
  sill: [61, 97, 72, 66],
  under: [58, 172, 88, 80.7],
  wall: [148, 40, 108, 99],
  art: [247, 40, 90, 82.5],
  ceiling: [146, -21, 116, 106.3],
  corner: [286, -8, 108, 99],
  stand: [-27, 97, 134, 122.8],
  shelf: [206, 105, 124, 113.7],
  green: [257, 106, 122, 111.8],
  rug: [80, 156, 200, 183.3],
  left: [-24, 166, 160, 146.7],
  right: [220, 166, 160, 146.7],
};
/** 방 너비만큼 길게 매달려서 자리만 잘라 보면 일부만 보이는 것 */
const WIDE = new Set(["garland", "lights"]);
/** 상점과 집 꾸미기 칸에서 가구가 놓인 자리만 잘라 보일 네모. 넓게 매달린 것은 undefined다 */
export const cropOf = (name: string) => (WIDE.has(name) ? undefined : ZONE_CROPS[FURNITURE_ZONES[name]!]);

/** 가로줄이 놓이는 깊이. 앞으로 올수록 간격이 넓어진다. 방 그림판은 다섯째 줄 언저리에서 끝나고 그 뒤는 크게 보기에서만 보인다 */
const FLOOR_ROWS: Record<TFloorMaterial, number[]> = {
  carpet: [14, 34, 58, 86, 116, 150, 188, 230, 276],
  tile: [14, 32, 55, 84, 118, 160, 210, 268],
  sheet: [44, 128, 236],
  plank: [16, 36, 61, 92, 134, 186, 248, 320],
};

/** 바닥 재질마다 다른 선. 방 안쪽으로 갈수록 좁아지게 그어서 바닥이 누워 보인다 */
const floorLinesOf = (material: TFloorMaterial, y: number, depth: number) => {
  const last = FLOOR_ROWS[material].findIndex(dy => dy >= depth);
  const ends = last < 0 ? FLOOR_ROWS[material] : FLOOR_ROWS[material].slice(0, last + 1);
  const at = (x: number, dy: number) => `${(180 + (x - 180) * (1 + dy / 250)).toFixed(1)} ${y + dy}`;
  const across = (dy: number) => `M${LEFT} ${y + dy} L${RIGHT} ${y + dy}`;
  if (material === "carpet")
    return ends
      .flatMap((dy, row) => range(Math.floor(LEFT / 34), Math.ceil(RIGHT / 34)).map(col => `M${at(col * 34 + (row % 2) * 17 + (Math.abs(col * 7 + row * 5) % 9), dy)} l3 -5 l3 5`))
      .join(" ");
  if (material === "tile" || material === "sheet") {
    const gap = material === "tile" ? 46 : 124;
    const seams = range(Math.floor((LEFT - 180) / gap), Math.ceil((RIGHT - 180) / gap)).map(col => `M${at(180 + col * gap, 2)} L${at(180 + col * gap, depth)}`);
    return [...ends.map(across), ...seams].join(" ");
  }
  return ends
    .flatMap((dy, row) => [across(dy), ...range(Math.floor(LEFT / 104) - 1, Math.ceil(RIGHT / 104)).map(col => `M${at(col * 104 + (row % 2) * 52, (ends[row - 1] ?? 0) + 1)} L${at(col * 104 + (row % 2) * 52, dy)}`)])
    .join(" ");
};

export const Floor = ({ y = 224, bottom = 340, color, line, material }: { y?: number; bottom?: number; color: string; line: string; material: TFloorMaterial }) => (
  <>
    <path d={`M${LEFT} ${y} L-10 ${y} C80 ${y - 3} 280 ${y + 3} 370 ${y - 1} L${RIGHT} ${y - 1} L${RIGHT} ${bottom} L${LEFT} ${bottom} Z`} fill={color} />
    <path d={floorLinesOf(material, y, bottom - y)} stroke={line} strokeWidth={2} />
  </>
);

/** 벽지 무늬 칸 번호. 그림 안쪽 칸 자리는 그대로 두고 bleed 영역까지 칸을 늘린다 */
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const cols = (dx: number) => range(Math.floor(LEFT / dx) - 1, Math.ceil(RIGHT / dx));
const rows = (dy: number, last: number) => range(Math.floor(-BLEED_Y / dy) - 1, last);
const cells = (dx: number, dy: number, lastRow: number) => rows(dy, lastRow).flatMap(row => cols(dx).map(col => ({ col, row })));
const isOddRow = (row: number) => Math.abs(row) % 2 === 1;

export const GLASS = "M34 66 C60 62 104 63 128 67 C131 92 130 124 127 150 C100 153 62 152 36 149 C32 120 32 92 34 66 Z";

/** 벽지 무늬. 벽 전체에 옅게 깐다 */
const WallPattern = ({ pattern }: { pattern: IHome["pattern"] }) => {
  if (pattern === "dots")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.8}>
        {cells(48, 46, 4).map(({ col, row }) => (
          <circle key={`${col}-${row}`} cx={col * 48 + (isOddRow(row) ? 24 : 0) + 6} cy={row * 46 + 14} r={5} />
        ))}
      </g>
    );
  if (pattern === "hearts")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.85}>
        {cells(48, 56, 3).map(({ col, row }) => {
          const x = col * 48 + (isOddRow(row) ? 24 : 0) + 8;
          const y = row * 56 + 18;
          return <path key={`${col}-${row}`} d={`M${x} ${y + 7} c-6-4-9-7-9-11 0-3 2-5 4.5-5 2 0 3.5 1.2 4.5 3 1-1.8 2.5-3 4.5-3 2.5 0 4.5 2 4.5 5 0 4-3 7-9 11Z`} />;
        })}
      </g>
    );
  if (pattern === "check")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.45}>
        {cols(40).map(col => (
          <rect key={`v${col}`} x={col * 40} y={-BLEED_Y} width={20} height={240 + BLEED_Y} />
        ))}
        {rows(40, 5).map(row => (
          <rect key={`h${row}`} x={LEFT} y={row * 40} width={RIGHT - LEFT} height={20} />
        ))}
      </g>
    );
  if (pattern === "stripes")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.55}>
        {cols(40).map(col => (
          <rect key={col} x={col * 40} y={-BLEED_Y} width={16} height={240 + BLEED_Y} />
        ))}
      </g>
    );
  return null;
};

/** 처음부터 있던 가구 다섯 개. 벽과 바닥 경계를 올리기 전 좌표라 ROOM_LIFT만큼 올려서 그린다 */
const FURNITURE: Record<string, ReactNode> = {
  frame: (
    <>
      <path d="M262 74 C282 72 304 72 322 75 C324 92 323 108 321 122 C302 124 282 124 263 122 C261 106 261 90 262 74 Z" fill="#dcae86" />
      <path d="M269 80.5 C284 79 302 79 316 81 C317 93 317 105 315 116 C301 117.5 283 117.5 269.5 116 C268 104 268 92 269 80.5 Z" fill="#fff6ec" strokeWidth={2} />
      <path d="M274 85 h36.5 v26.5 h-36.5 Z" fill="#fde3ea" strokeWidth={1.4} />
      <path d="M292 109.5 c-7.5-5-12.5-9-12.5-14.8 0-4 2.5-6.6 5.8-6.6 3.3 0 5.2 1.8 6.7 5 1.5-3.2 3.4-5 6.7-5 3.3 0 5.8 2.6 5.8 6.6 0 5.8-5 9.8-12.5 14.800Z" fill="#e8695a" strokeWidth={2} />
      <path d="M284 92.5 c.6-1.2 1.6-1.7 2.8-1.5" stroke="#ffffff" strokeWidth={1.8} />
    </>
  ),
  plant: (
    <>
      <path d="M317 198 C313 188 308 182 302 179 M318 198 C318 186 317 176 314 168 M319 198 C321 186 325 177 331 172 M317 198 C311 194 305 193 299 194 M320 198 C326 193 331 191 337 191" stroke="#5f9a5c" strokeWidth={2.6} />
      <path d="M316 172 C307 169 304 160 309 152 C318 156 321 164 316 172 Z" fill="#8cc68f" strokeWidth={2.2} />
      <path d="M304 182 C294 183 288 177 289 168 C299 167 306 173 304 182 Z" fill="#7dbb80" strokeWidth={2.2} />
      <path d="M329 176 C326 166 330 158 340 156 C343 166 339 174 329 176 Z" fill="#7dbb80" strokeWidth={2.2} />
      <path d="M301 196 C293 201 285 198 283 190 C291 185 299 188 301 196 Z" fill="#a9d99c" strokeWidth={2.2} />
      <path d="M334 193 C334 184 341 178 349 180 C350 189 343 195 334 193 Z" fill="#a9d99c" strokeWidth={2.2} />
      <path d="M319 184 C312 177 312 168 319 162 C327 168 327 178 319 184 Z" fill="#9ccf9a" strokeWidth={2.2} />
      <path d="M319 181 V167 M303 180 L293 171 M330 174 L338 160 M299 195 L287 191 M336 192 L346 183 M315 169 L311 157" stroke="#5f9a5c" strokeWidth={1.4} />
      <path d="M303 202 L332 202 C332 210 331 217 329 222 L306 222 C304 217 303 210 303 202 Z" fill="#e8a27a" strokeWidth={2.6} />
      <path d="M299.5 196 H335.5 V204 H299.5 Z" fill="#f0b48f" strokeWidth={2.4} />
      <path d="M305.5 212 q3.4 3.4 6.8 0 t6.8 0 t6.8 0 t4.4 0" stroke="#fff6ec" strokeWidth={2} />
    </>
  ),
  rug: (
    <>
      <path d="M96 300 C120 284 240 284 264 300 C270 314 240 324 180 324 C120 324 90 314 96 300 Z" fill="#b9a4e6" />
      <path d="M109 302 C132 290 228 290 251 302 C255 312 230 319.5 180 319.5 C130 319.5 105 312 109 302 Z" fill="#fff6ec" strokeWidth={0} />
      <path d="M115 302.5 C136 292.5 224 292.5 245 302.5 C248 311 224 317.5 180 317.5 C136 317.5 112 311 115 302.5 Z" fill="#cdbcf0" strokeWidth={0} />
      <path d="M180 312.5 c-16-2.6-26-5-26-8 0-2.2 5-3.4 11.5-3.4 6.5 0 11.5.9 14.5 2.6 3-1.7 8-2.6 14.5-2.6 6.5 0 11.5 1.2 11.5 3.4 0 3-10 5.4-26 8Z" fill="#f7b2c4" strokeWidth={1.6} />
    </>
  ),
  lamp: (
    <>
      <path d="M26 226 C26 219 54 219 54 226 Z" fill="#b98a62" strokeWidth={2.4} />
      <path d="M38.2 221 V160 H41.8 V221 Z" fill="#c9966b" strokeWidth={1.8} />
      <circle cx="40" cy="190" r="3.4" fill="#dcae86" strokeWidth={1.8} />
      <path d="M51 160 v11" strokeWidth={1.6} />
      <circle cx="51" cy="173" r="2.2" fill="#e8695a" strokeWidth={1.5} />
      <path d="M22 160 C25 147 28 137 31 129 L49 129 C52 137 55 147 58 160 C46 164 34 164 22 160 Z" fill="#f6cf5f" strokeWidth={2.6} />
      <path d="M31 160 C32 148 34 138 36 130 M40 162 V130 M49 160 C48 148 46 138 44 130" stroke="#e0a93a" strokeWidth={1.6} />
      <path d="M22 160 C34 164 46 164 58 160 L57 155.5 C46 159.5 34 159.5 23 155.5 Z" fill="#fff6ec" strokeWidth={1.6} />
      <path d="M31 129 L49 129 L50.5 133 C44 135 36 135 29.5 133 Z" fill="#fff6ec" strokeWidth={1.6} />
    </>
  ),
  shelf: (
    <>
      <path d="M247 224 C246 196 246 168 247 141 L291 141 C292 168 292 196 291 224 Z" fill="#c9966b" />
      <path d="M251.5 219 V147 H286.5 V219 Z" fill="#a8744c" strokeWidth={1.8} />
      <path d="M254 169 V151 h5 V169 Z M271 169 V152 h4.5 V169 Z" fill="#e8695a" strokeWidth={1.5} />
      <path d="M259.5 169 V154 h4.5 V169 Z" fill="#f6cf5f" strokeWidth={1.5} />
      <path d="M264.5 169 V149.5 h5.5 V169 Z" fill="#8fb4e3" strokeWidth={1.5} />
      <path d="M276.5 169 L281 151.5 L285.5 153 L281.5 169 Z" fill="#9ccf9a" strokeWidth={1.5} />
      <path d="M254.5 193 c-1.6-9 9.6-9 8 0 Z" fill="#f7b2c4" strokeWidth={1.5} />
      <path d="M258.5 185.5 c-2.6-2-2.6-5.5 0-7.5 2.6 2 2.6 5.5 0 7.500Z M258.5 186 c-3.6.4-5.6-1.8-5.4-4.6 3.2-.4 5.2 1.6 5.4 4.600Z M258.5 186 c3.6.4 5.6-1.8 5.4-4.6-3.2-.4-5.2 1.6-5.4 4.600Z" fill="#8cc68f" strokeWidth={1.3} />
      <path d="M267 193 V177 h4.5 V193 Z M281.5 193 V178.5 h4 V193 Z" fill="#b9a4e6" strokeWidth={1.5} />
      <path d="M272 193 V175 h5 V193 Z" fill="#fff6ec" strokeWidth={1.5} />
      <path d="M277.5 193 V179 h3.5 V193 Z" fill="#e8695a" strokeWidth={1.5} />
      <path d="M254 218 V203 h14 V218 Z" fill="#fff6ec" strokeWidth={1.6} />
      <path d="M261 215 c-3.6-2.4-5.6-4.2-5.6-6.6 0-1.8 1.2-3 2.7-3 1.4 0 2.3.8 2.9 2.2.6-1.4 1.5-2.2 2.9-2.2 1.5 0 2.7 1.2 2.7 3 0 2.4-2 4.2-5.6 6.600Z" fill="#e8695a" strokeWidth={1.3} />
      <path d="M271 218 V212.5 h14.5 V218 Z" fill="#8fb4e3" strokeWidth={1.5} />
      <path d="M272 212.5 V207.5 h12 V212.5 Z" fill="#f6cf5f" strokeWidth={1.5} />
      <path d="M249 169 H289 V173 H249 Z M249 193 H289 V197 H249 Z" fill="#dcae86" strokeWidth={1.8} />
      <path d="M244 141 H294 V146.5 H244 Z M245.5 219 H292.5 V225 H245.5 Z" fill="#dcae86" strokeWidth={2.2} />
    </>
  ),
};

export const ROOM_LIFT = 18;

/** 제자리에 놓인 가구 그림. 모르는 이름이면 undefined다 */
export const furnitureArtOf = (name: string): ReactNode | undefined =>
  FURNITURE[name] ? <g transform={`translate(0 ${-ROOM_LIFT})`}>{FURNITURE[name]}</g> : (ZONE_FURNITURE_ART[name] ?? OBJET_ART[name]);

/** 벽지와 걸레받이. 창문과 가구는 이 위에 그린다 */
export const Wall = ({ home }: { home: IHome }) => (
  <>
    <rect x={LEFT} y={-BLEED_Y} width={RIGHT - LEFT} height={230 + BLEED_Y} fill={WALLS[home.wall].color} stroke="none" />
    <WallPattern pattern={home.pattern} />
    <path d={`M${LEFT} 196 L-10 196 C80 194 280 198 370 195 L${RIGHT} 195 L${RIGHT} 210 L${LEFT} 210 Z`} fill="#ffffff" strokeWidth={2.2} strokeOpacity={0.55} />
  </>
);

export const Tree = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-6 0 C-5 -14 -6 -26 -4 -36 L6 -36 C7 -26 6 -14 7 0 Z" fill="#b98a62" />
    <path d="M0 -40 C-22 -38 -34 -52 -30 -68 C-38 -82 -24 -100 -8 -96 C-2 -110 22 -108 26 -94 C42 -92 44 -70 34 -62 C38 -46 20 -36 0 -40 Z" fill="#9ccf9a" />
    <path d="M-12 -70 c4 2 8 2 10 0 M10 -80 c3 2 7 1 9-1" strokeWidth={2.2} />
  </g>
);

export const Flower = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <g transform={`translate(${x} ${y})`} strokeWidth={2}>
    <path d="M0 0 C0 -6 1 -10 0 -14" />
    {[0, 72, 144, 216, 288].map(r => (
      <ellipse key={r} cx="0" cy="-20" rx="3.4" ry="4.4" fill={color} transform={`rotate(${r} 0 -16) translate(0 -1)`} />
    ))}
    <circle cx="0" cy="-16" r="2.6" fill="#f6cf5f" />
  </g>
);
