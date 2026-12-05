import { useId, type ReactNode } from "react";
import { CURTAINS, DEFAULT_HOME, FLOORS, WALLS, type IHome } from "./home";

export type TScene = "room" | "night" | "park" | "stage" | "love";

const INK = "#2d2b28";

/** 장면마다 그림 바깥(넓은 화면의 양옆)을 채우는 벽과 바닥 색. 바닥이 시작하는 높이는 그림과 같다 */
export const sceneFillOf = (scene: TScene, home: IHome) => {
  if (scene === "park") return "linear-gradient(#cfe6f7 0 60%, #a8d89a 60% 100%)";
  if (scene === "stage") return "linear-gradient(#3d3352 0 72%, #b98a62 72% 100%)";
  return `linear-gradient(${WALLS[home.wall].color} 0 68%, ${FLOORS[home.floor].color} 68% 100%)`;
};

/**
 * 다마고치 방의 손그림 배경. 360 x 330 그림을 가운데 두고 크기를 바꾸지 않는다.
 * 캐릭터와 같은 흔들림 필터를 걸어서 선이 삐뚤빼뚤하게 보인다
 */
export const Scenery = ({ scene, home = DEFAULT_HOME, width = 360, className }: { scene: TScene; home?: IHome; width?: number; className?: string }) => {
  const id = `scene${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      viewBox="0 0 360 330"
      width={width}
      height={Math.round((width * 330) / 360)}
      className={className ?? "pointer-events-none absolute top-0 left-1/2 -translate-x-1/2"}
      fill="none"
      stroke={INK}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <defs>
        <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves={2} seed={7} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={3.4} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      <g filter={`url(#${id})`}>{sceneOf(scene, home)}</g>
    </svg>
  );
};

const Floor = ({ y = 224, color, line }: { y?: number; color: string; line: string }) => (
  <>
    <path d={`M-10 ${y} C80 ${y - 3} 280 ${y + 3} 370 ${y - 1} L370 340 L-10 340 Z`} fill={color} />
    <path d={`M30 ${y + 30} h70 M150 ${y + 22} h90 M270 ${y + 40} h60 M60 ${y + 70} h80 M200 ${y + 80} h70`} stroke={line} strokeWidth={2.4} />
  </>
);

/** 커튼 달린 창문. sky에 따라 낮이나 밤이 된다 */
const Window = ({ night = false, curtain }: { night?: boolean; curtain: string }) => (
  <>
    <path d="M34 66 C60 62 104 63 128 67 C131 92 130 124 127 150 C100 153 62 152 36 149 C32 120 32 92 34 66 Z" fill={night ? "#34406b" : "#cfe6f7"} strokeWidth={4} />
    {night ? (
      <>
        <path d="M100 84 c-9 2-14 10-12 19 2 8 10 13 19 11-6 5-17 4-23-3-6-8-4-20 4-26 4-2 8-3 12-1Z" fill="#f6e7a8" strokeWidth={2.4} />
        <path d="M54 88 l1.4 3 3 .4-2.2 2 .6 3-2.8-1.4-2.8 1.4.6-3-2.2-2 3-.4Z M70 120 l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3Z" fill="#fff6ec" strokeWidth={1.6} />
      </>
    ) : (
      <>
        <circle cx="104" cy="90" r="12" fill="#ffd36b" strokeWidth={2.4} />
        <path d="M48 126 c0-6 8-8 12-4 2-6 12-6 14 0 6-1 8 6 4 8 H50 c-3 0-4-2-2-4Z" fill="#ffffff" strokeWidth={2.4} />
      </>
    )}
    <path d="M81 65 C82 92 80 125 82 151 M35 108 C66 106 98 110 129 107" strokeWidth={4} />
    <path d="M26 58 C44 66 42 96 40 120 C38 140 30 150 22 156 C20 120 22 86 26 58 Z" fill={curtain} />
    <path d="M136 58 C118 66 120 96 122 120 C124 140 132 150 140 156 C142 120 140 86 136 58 Z" fill={curtain} />
    <path d="M18 56 C60 52 104 52 144 56" strokeWidth={4} />
    <path d="M30 154 C64 158 100 157 132 154" strokeWidth={4} />
  </>
);

/** 벽지 무늬. 벽 전체에 옅게 깐다 */
const WallPattern = ({ pattern }: { pattern: IHome["pattern"] }) => {
  if (pattern === "dots")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.8}>
        {Array.from({ length: 40 }, (_, i) => (
          <circle key={i} cx={(i % 8) * 48 + (Math.floor(i / 8) % 2 ? 24 : 0) + 6} cy={Math.floor(i / 8) * 46 + 14} r={5} />
        ))}
      </g>
    );
  if (pattern === "hearts")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.85}>
        {Array.from({ length: 32 }, (_, i) => {
          const x = (i % 8) * 48 + (Math.floor(i / 8) % 2 ? 24 : 0) + 8;
          const y = Math.floor(i / 8) * 56 + 18;
          return <path key={i} d={`M${x} ${y + 7} c-6-4-9-7-9-11 0-3 2-5 4.5-5 2 0 3.5 1.2 4.5 3 1-1.8 2.5-3 4.5-3 2.5 0 4.5 2 4.5 5 0 4-3 7-9 11Z`} />;
        })}
      </g>
    );
  if (pattern === "check")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.45}>
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={`v${i}`} x={i * 40} y={-10} width={20} height={240} />
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={`h${i}`} x={-10} y={i * 40} width={380} height={20} />
        ))}
      </g>
    );
  if (pattern === "stripes")
    return (
      <g fill="#ffffff" stroke="none" opacity={0.55}>
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={i * 40} y={-10} width={16} height={240} />
        ))}
      </g>
    );
  return null;
};

/** 가구 하나씩. 자리가 정해져 있어서 여러 개를 놓아도 겹치지 않는다 */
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

const ROOM_LIFT = 18;

const Room = ({ home, night = false, hearts = false }: { home: IHome; night?: boolean; hearts?: boolean }) => (
  <>
    <rect x={-10} y={-10} width={380} height={240} fill={WALLS[home.wall].color} stroke="none" />
    <WallPattern pattern={home.pattern} />
    {hearts && <Hearts />}
    <Window night={night} curtain={CURTAINS[home.curtain].color} />
    {/* 캐릭터를 올린 만큼 벽과 바닥 경계와 가구도 같이 올려서, 가구가 캐릭터 발보다 너무 아래로 보이지 않게 한다. */}
    <g transform={`translate(0 ${-ROOM_LIFT})`}>
      {home.furniture.includes("frame") && FURNITURE.frame}
      {home.furniture.includes("shelf") && FURNITURE.shelf}
    </g>
    <Floor y={224 - ROOM_LIFT} color={FLOORS[home.floor].color} line={FLOORS[home.floor].line} />
    <g transform={`translate(0 ${-ROOM_LIFT})`}>
      {home.furniture.includes("rug") && FURNITURE.rug}
      {home.furniture.includes("lamp") && FURNITURE.lamp}
      {home.furniture.includes("plant") && FURNITURE.plant}
    </g>
  </>
);

const Hearts = () => (
  <>
    {[
      [200, 50, 1],
      [240, 150, 0.8],
      [168, 120, 0.7],
      [330, 160, 0.9],
      [20, 190, 0.8],
      [150, 30, 0.6],
    ].map(([x, y, k]) => (
      <path
        key={`${x}-${y}`}
        d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z"
        transform={`translate(${x} ${y}) scale(${k})`}
        fill="#f7b2c4"
        strokeWidth={2.4}
      />
    ))}
  </>
);

const Tree = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-6 0 C-5 -14 -6 -26 -4 -36 L6 -36 C7 -26 6 -14 7 0 Z" fill="#b98a62" />
    <path d="M0 -40 C-22 -38 -34 -52 -30 -68 C-38 -82 -24 -100 -8 -96 C-2 -110 22 -108 26 -94 C42 -92 44 -70 34 -62 C38 -46 20 -36 0 -40 Z" fill="#9ccf9a" />
    <path d="M-12 -70 c4 2 8 2 10 0 M10 -80 c3 2 7 1 9-1" strokeWidth={2.2} />
  </g>
);

const Flower = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <g transform={`translate(${x} ${y})`} strokeWidth={2}>
    <path d="M0 0 C0 -6 1 -10 0 -14" />
    {[0, 72, 144, 216, 288].map(r => (
      <ellipse key={r} cx="0" cy="-20" rx="3.4" ry="4.4" fill={color} transform={`rotate(${r} 0 -16) translate(0 -1)`} />
    ))}
    <circle cx="0" cy="-16" r="2.6" fill="#f6cf5f" />
  </g>
);

const sceneOf = (scene: TScene, home: IHome): ReactNode => {
  if (scene === "park" || scene === "stage") return SCENES[scene];
  return <Room home={home} night={scene === "night"} hearts={scene === "love"} />;
};

const SCENES = {
  park: (
    <>
      <circle cx="300" cy="58" r="20" fill="#ffd36b" />
      <path d="M300 26 v-8 M330 38 l6-5 M338 62 h8 M270 38 l-6-5" strokeWidth={2.6} />
      <path d="M40 60 c0-8 10-12 16-6 4-9 18-8 20 1 8-1 11 8 5 11 H44 c-5 0-6-3-4-6Z" fill="#ffffff" strokeWidth={2.6} />
      <path d="M160 40 c0-6 8-9 12-4 3-7 14-6 15 1 6-1 8 6 4 8 H163 c-4 0-5-2-3-5Z" fill="#ffffff" strokeWidth={2.4} />
      <path d="M-10 206 C40 180 100 178 150 198 C200 176 290 172 370 200 L370 340 L-10 340 Z" fill="#a8d89a" />
      <path d="M140 340 C150 300 170 270 190 250 C200 240 210 232 216 226 L238 226 C232 236 224 250 220 266 C214 290 216 320 222 340 Z" fill="#ecd6bb" strokeWidth={2.6} />
      <Tree x={50} y={214} k={1.1} />
      <Tree x={318} y={206} k={0.9} />
      <Flower x={92} y={268} color="#f7b2c4" />
      <Flower x={112} y={300} color="#fff6ec" />
      <Flower x={276} y={262} color="#b9a4e6" />
      <Flower x={300} y={300} color="#f7b2c4" />
      <path d="M30 290 l4-8 4 8 M330 240 l3-7 3 7 M250 310 l4-8 4 8" stroke="#5f9a5c" strokeWidth={2.2} />
    </>
  ),
  stage: (
    <>
      <path d="M120 0 L240 0 L310 250 L50 250 Z" fill="#fff6c8" stroke="none" opacity={0.35} />
      <path d="M-10 -4 C10 60 20 160 6 240 C30 236 50 238 66 244 C60 160 70 70 80 -4 Z" fill="#e8695a" />
      <path d="M370 -4 C350 60 340 160 354 240 C330 236 310 238 294 244 C300 160 290 70 280 -4 Z" fill="#e8695a" />
      <path d="M30 20 C34 90 36 160 28 236 M330 20 C326 90 324 160 332 236" stroke="#b9473c" strokeWidth={2.4} />
      <path d="M-10 -4 H370 V20 C350 34 330 34 312 20 C294 34 274 34 256 20 C238 34 218 34 200 20 C182 34 162 34 144 20 C126 34 106 34 88 20 C70 34 50 34 32 20 C20 30 0 30 -10 22 Z" fill="#c9524a" />
      <path d="M-10 238 C80 234 280 236 370 240 L370 340 L-10 340 Z" fill="#b98a62" />
      <path d="M20 270 h80 M150 262 h70 M260 280 h80 M60 310 h70 M200 316 h90" stroke="#9c714d" strokeWidth={2.4} />
      <path d="M100 70 l2 4 4.4.6-3.2 3 .8 4.4-4-2.2-4 2.2.8-4.4-3.2-3 4.4-.6Z M262 90 l1.6 3.2 3.4.4-2.4 2.4.6 3.4-3.2-1.6-3 1.6.6-3.4-2.4-2.4 3.4-.4Z" fill="#f6cf5f" strokeWidth={1.8} />
    </>
  ),
};
