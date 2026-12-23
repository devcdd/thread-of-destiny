import { useId, type ReactNode } from "react";
import { ZONE_FURNITURE_ART } from "./furnitureArt";
import { OBJET_ART } from "./objetArt";
import { CURTAINS, DEFAULT_HOME, FLOORS, FURNITURE_ZONES, inDrawOrder, WALLS, type IHome, type TFloorMaterial, type TFurnitureZone } from "@/features/pet/home";
import type { IWeather } from "@/features/map/api";

const INK = "#2d2b28";

/** 그림 바깥으로 더 그리는 폭. 연인 키우기 화면 최대 폭(max-w-3xl)에 방을 가장 작게 그린 때와 방 최대 높이까지 덮는다 */
const BLEED_X = 460;
export const BLEED_Y = 160;
export const LEFT = -BLEED_X;
export const RIGHT = 360 + BLEED_X;

/**
 * 연인 키우기 방의 작은 미리보기. 상점과 집 꾸미기의 칸에 쓴다. 살아 움직이는 방은 stageRoom이 여기 그림을 읽어 canvas에 그린다.
 * 캐릭터와 같은 흔들림 필터를 걸어서 선이 삐뚤빼뚤하게 보인다. focus에 가구 이름을 주면 그 가구가 놓이는 자리만 크게 보여 준다
 */
export const Scenery = ({ home = DEFAULT_HOME, width = 360, focus, className }: { home?: IHome; width?: number; focus?: string; className?: string }) => {
  const id = `scene${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const sky = skyOf(false);
  const crop = focus ? cropOf(focus) : undefined;
  const [x, y, w, h] = crop ?? [-10, -10, 380, 350];
  return (
    <svg
      viewBox={crop ? crop.join(" ") : "0 0 360 330"}
      width={width}
      height={Math.round((width * 330) / 360)}
      className={className}
      fill="none"
      stroke={INK}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <defs>
        {/* 벽은 그림 바깥까지 이어지므로 보이는 자리만 흔든다. */}
        <filter id={id} filterUnits="userSpaceOnUse" x={x} y={y} width={w} height={h}>
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves={2} seed={7} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={3.4} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <clipPath id={`${id}glass`}>
          <path d={GLASS} />
        </clipPath>
      </defs>
      <g filter={`url(#${id})`}>
        <Wall home={home} />
        <WindowGlass sky={sky} />
        <g clipPath={`url(#${id}glass)`}>{sky.scenery}</g>
        <RoomFront home={home} />
      </g>
    </svg>
  );
};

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
const cropOf = (name: string) => (WIDE.has(name) ? undefined : ZONE_CROPS[FURNITURE_ZONES[name]!]);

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

type TFalling = "rain" | "snow";

export interface ISky {
  night: boolean;
  color: string;
  /** 창 안에 그릴 해, 달, 구름 */
  scenery: ReactNode;
  falling?: TFalling;
}

const SUN_RAYS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4;
  const at = (r: number) => `${(104 + Math.cos(angle) * r).toFixed(1)} ${(90 + Math.sin(angle) * r).toFixed(1)}`;
  return `M${at(16)} L${at(20)}`;
}).join(" ");

const sun = (
  <>
    <g data-part="rays" stroke="#e8a63a" strokeWidth={2.2}>
      <path d={SUN_RAYS} />
    </g>
    <circle cx="104" cy="90" r="12" fill="#ffd36b" strokeWidth={2.4} />
  </>
);
const moon = <path d="M100 84 c-9 2-14 10-12 19 2 8 10 13 19 11-6 5-17 4-23-3-6-8-4-20 4-26 4-2 8-3 12-1Z" fill="#f6e7a8" strokeWidth={2.4} />;
const stars = (
  <g fill="#fff6ec" strokeWidth={1.6}>
    <path data-part="star" d="M54 88 l1.4 3 3 .4-2.2 2 .6 3-2.8-1.4-2.8 1.4.6-3-2.2-2 3-.4Z" />
    <path data-part="star-late" d="M70 120 l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3Z" />
  </g>
);

/** 구름은 좌우로 천천히 떠다닌다. slow는 다른 구름과 속도와 방향을 달리해서 둘이 같이 움직이지 않게 한다 */
const cloud = (x: number, y: number, fill: string, k = 1, slow = false) => (
  <g data-part={slow ? "cloud-slow" : "cloud"}>
    <path d="M0 0 c0-6 8-8 12-4 2-6 12-6 14 0 6-1 8 6 4 8 H2 c-3 0-4-2-2-4Z" transform={`translate(${x} ${y}) scale(${k})`} fill={fill} strokeWidth={2.4 / k} />
  </g>
);

/** 창밖 하늘. 날씨를 모르면 맑음으로 본다 */
export const skyOf = (night: boolean, kind: IWeather["kind"] = "clear"): ISky => {
  if (kind === "partly")
    return night
      ? { night, color: "#34406b", scenery: <>{moon}{cloud(56, 112, "#7b84a6", 1.3)}</> }
      : { night, color: "#cfe6f7", scenery: <>{sun}{cloud(84, 98, "#ffffff", 1.2)}{cloud(46, 128, "#ffffff", 1, true)}</> };
  if (kind === "cloudy")
    return night
      ? { night, color: "#3b4256", scenery: <>{cloud(44, 92, "#6b7490", 1.4)}{cloud(78, 126, "#6b7490", 1.2, true)}</> }
      : { night, color: "#d5dde6", scenery: <>{cloud(44, 92, "#eef1f5", 1.4)}{cloud(78, 126, "#eef1f5", 1.2, true)}</> };
  if (kind === "rain" || kind === "snow")
    return {
      night,
      color: night ? "#39404f" : kind === "rain" ? "#b9c4d0" : "#dfe6ee",
      scenery: <>{cloud(40, 80, night ? "#5d6680" : "#9aa5b3", 1.5)}{cloud(84, 84, night ? "#5d6680" : "#aeb8c4", 1.2, true)}</>,
      falling: kind,
    };
  return night ? { night, color: "#34406b", scenery: <>{moon}{stars}</> } : { night, color: "#cfe6f7", scenery: <>{sun}{cloud(48, 126, "#ffffff")}</> };
};

/** 창 유리. 그 너머 하늘은 유리 안쪽만 보이게 잘라 그리고, 창틀과 커튼은 그 위에 덮게 WindowFrame이 따로 그린다 */
export const WindowGlass = ({ sky }: { sky: ISky }) => <path d={GLASS} fill={sky.color} strokeWidth={4} />;

export const WindowFrame = ({ curtain }: { curtain: string }) => (
  <>
    <path d="M81 65 C82 92 80 125 82 151 M35 108 C66 106 98 110 129 107" strokeWidth={4} />
    <g data-part="curtain">
      <path d="M26 58 C44 66 42 96 40 120 C38 140 30 150 22 156 C20 120 22 86 26 58 Z" fill={curtain} />
      <path d="M136 58 C118 66 120 96 122 120 C124 140 132 150 140 156 C142 120 140 86 136 58 Z" fill={curtain} />
      <path d="M31 72 C34 92 32 118 28 140 M131 72 C128 92 130 118 134 140" strokeWidth={2} strokeOpacity={0.35} />
    </g>
    <path d="M18 56 C60 52 104 52 144 56" strokeWidth={4} />
    <path d="M30 154 C64 158 100 157 132 154" strokeWidth={4} />
  </>
);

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
      <path d="M262 74 C282 72 304 72 322 75 C324 92 323 108 321 122 C302 124 282 124 263 122 C261 106 261 90 262 74 Z" fill="#fff6ec" />
      <path d="M292 112 c-9-6-15-11-15-18 0-5 3-8 7-8 4 0 6 2 8 6 2-4 4-6 8-6 4 0 7 3 7 8 0 7-6 12-15 18Z" fill="#e8695a" strokeWidth={2.4} />
    </>
  ),
  plant: (
    <>
      <path d="M300 222 C298 210 300 200 302 194 L332 194 C334 200 336 210 334 222 Z" fill="#e8a27a" />
      <path d="M318 194 C312 180 304 176 296 176 C302 184 308 190 316 194 M318 194 C320 178 326 170 336 168 C332 178 326 188 320 194 M318 194 C318 180 316 168 312 160" fill="#9ccf9a" />
    </>
  ),
  rug: <path d="M96 300 C120 284 240 284 264 300 C270 314 240 324 180 324 C120 324 90 314 96 300 Z" fill="#b9a4e6" />,
  lamp: (
    <>
      <path d="M24 226 C30 222 50 222 56 226" strokeWidth={4} />
      <path d="M40 224 C40 200 41 180 40 160" strokeWidth={3.4} />
      <path d="M26 160 C28 146 30 136 32 130 L48 130 C50 136 52 146 54 160 Z" fill="#f6cf5f" />
      <path d="M30 168 c6 4 14 4 20 0" stroke="#f6cf5f" strokeWidth={2} opacity={0.6} />
    </>
  ),
  shelf: (
    <>
      <path d="M246 224 C245 196 246 168 248 140 L290 140 C292 168 292 196 290 224 Z" fill="#c9966b" />
      <path d="M247 172 h43 M247 200 h43" />
      <path d="M254 170 v-22 M261 170 v-26 M268 170 v-20" stroke="#e8695a" strokeWidth={4} />
      <path d="M256 198 v-18 M264 198 v-22" stroke="#8fb4e3" strokeWidth={4} />
      <path d="M276 198 c0-8 10-8 10 0 Z" fill="#9ccf9a" strokeWidth={2.4} />
    </>
  ),
};

export const ROOM_LIFT = 18;

/** 제자리에 놓인 가구 그림. 모르는 이름이면 undefined다 */
export const furnitureArtOf = (name: string): ReactNode | undefined =>
  FURNITURE[name] ? <g transform={`translate(0 ${-ROOM_LIFT})`}>{FURNITURE[name]}</g> : (ZONE_FURNITURE_ART[name] ?? OBJET_ART[name]);

/** 그 자리에 놓인 가구만 그린다 */
const Placed = ({ furniture, zones }: { furniture: string[]; zones: TFurnitureZone[] }) => (
  <>
    {inDrawOrder(furniture)
      .filter(name => zones.includes(FURNITURE_ZONES[name]!))
      .map(name => (
        <g key={name}>{furnitureArtOf(name)}</g>
      ))}
  </>
);

/** 벽지와 걸레받이. 창문과 가구는 이 위에 그린다 */
export const Wall = ({ home }: { home: IHome }) => (
  <>
    <rect x={LEFT} y={-BLEED_Y} width={RIGHT - LEFT} height={230 + BLEED_Y} fill={WALLS[home.wall].color} stroke="none" />
    <WallPattern pattern={home.pattern} />
    <path d={`M${LEFT} 196 L-10 196 C80 194 280 198 370 195 L${RIGHT} 195 L${RIGHT} 210 L${LEFT} 210 Z`} fill="#ffffff" strokeWidth={2.2} strokeOpacity={0.55} />
  </>
);

const RoomFront = ({ home }: { home: IHome }) => (
  <>
    <WindowFrame curtain={CURTAINS[home.curtain].color} />
    <Placed furniture={home.furniture} zones={["wall", "art", "sill"]} />
    {/* 캐릭터를 올린 만큼 벽과 바닥 경계도 같이 올려서, 가구가 캐릭터 발보다 너무 아래로 보이지 않게 한다. */}
    <Floor y={224 - ROOM_LIFT} {...FLOORS[home.floor]} />
    <Placed furniture={home.furniture} zones={["rug", "stand", "shelf", "green", "under", "left", "right", "ceiling", "corner"]} />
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
