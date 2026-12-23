import type { ReactNode } from "react";
import { Flower, LEFT, RIGHT, Tree } from "./Scenery";

/** 자는 동안 캐릭터 뒤에 두는 머리판과 베개. 방 그림(360 x 330) 좌표고 침대 가운데가 x = 180이다 */
export const BED_BACK: ReactNode = (
  <>
    <path d="M84 326 L84 158 C84 128 126 116 180 116 C234 116 276 128 276 158 L276 326 Z" fill="#c9966b" />
    <path d="M100 250 L100 166 C100 144 134 134 180 134 C226 134 260 144 260 166 L260 250 Z" fill="#dcae86" strokeWidth={2.2} />
    <circle cx="84" cy="150" r="7" fill="#f6cf5f" strokeWidth={2.4} />
    <circle cx="276" cy="150" r="7" fill="#f6cf5f" strokeWidth={2.4} />
    <path d="M104 214 C98 184 112 168 136 170 C164 166 196 166 224 170 C248 168 262 184 256 214 C252 232 108 232 104 214 Z" fill="#fdfbf7" />
    <path d="M116 182 q4 6 2 12 M244 182 q-4 6 -2 12" strokeWidth={2} strokeOpacity={0.4} />
  </>
);

/** 캐릭터를 목까지 덮는 이불. 아래쪽에 발끝이 볼록하다 */
export const BED_FRONT: ReactNode = (
  <>
    <path d="M76 336 C70 296 74 250 88 232 C112 220 248 220 272 232 C286 250 290 296 284 336 Z" fill="#f7b2c4" />
    <g fill="#ffffff" stroke="none" opacity={0.75}>
      {[
        [104, 276], [138, 292], [172, 274], [206, 292], [240, 276], [262, 300], [96, 312], [154, 318], [198, 318], [230, 312],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={4.6} />
      ))}
    </g>
    <path d="M80 258 C78 246 82 236 88 231 C112 219 248 219 272 231 C278 236 282 246 280 258 C246 244 114 244 80 258 Z" fill="#fff6ec" />
    <path d="M142 306 c2 -12 28 -12 30 0 M188 306 c2 -12 28 -12 30 0" strokeWidth={2.4} strokeOpacity={0.45} />
  </>
);

/** 이불 아래 침대 발치. 방 그림판 아래라서 크게 보기에서만 보인다 */
export const BED_FOOT: ReactNode = (
  <>
    <ellipse cx="180" cy="384" rx="122" ry="8" fill="#30263c" fillOpacity={0.13} stroke="none" />
    <path d="M78 366 L79 384 L94 384 L95 366 M265 366 L266 384 L281 384 L282 366" fill="#b47f55" />
    <path d="M66 334 C104 330 256 330 294 334 C297 346 297 358 294 368 C256 371 104 371 66 368 C63 358 63 346 66 334 Z" fill="#c9966b" />
    <path d="M80 344 C116 341 244 341 280 344" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3} />
  </>
);

/** 노래를 들을 때 앉는 의자. 바닥에 닿는 가운데가 (0, 0)이다 */
export const CHAIR: ReactNode = (
  <g transform="translate(-75 -154)" strokeWidth={4}>
    <path d="M36 104 L33 154 M114 104 L117 154 M50 104 L49 140 M100 104 L101 140" strokeWidth={5} />
    <path d="M30 92 C28 60 30 30 36 16 C44 6 106 6 114 16 C120 30 122 60 120 92 Z" fill="#c9966b" />
    <path d="M50 26 C66 20 84 20 100 26" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={4} />
    <path d="M18 92 C40 86 110 86 132 92 C134 97 134 101 132 106 C110 109 40 109 18 106 C16 101 16 97 18 92 Z" fill="#f7b2c4" />
  </g>
);

/** 쓰다듬는 손. 손바닥 가운데가 (0, 0)이다 */
export const PAT_HAND: ReactNode = (
  <g transform="rotate(14) scale(1.35) translate(-23.5 -27)" strokeWidth={2.6}>
    <path
      d="M15.4 25.4V14.2c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v8.6-12c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v12-10.4c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v11.4-6.6c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v12.4c0 7.4-4.6 12-11.4 12-4.6 0-7.4-2-9.8-5.4l-4.4-6.4c-.9-1.3-.6-2.8.5-3.6 1.2-.8 2.6-.5 3.6.6Z"
      fill="#ffe3cf"
    />
    <ellipse cx="23" cy="33.6" rx="2.4" ry="1.4" fill="#ffb3b8" stroke="none" />
  </g>
);

/** 산책길 배경이 되풀이되는 폭. 층마다 다른 속도로 흘러도 이만큼 지나면 처음 모양과 이어진다 */
export const PARK_TILE = 480;

/** 산책길을 멀리 있는 것부터 나눈 층. 걸으면 가까운 층일수록 빨리 지나간다 */
export const PARK: Record<"hills" | "trees" | "path" | "front" | "near", ReactNode> = {
  // 이어 붙인 자리에 세로선이 생기지 않게 면과 위아래 선을 따로 그린다.
  hills: (
    <>
      <path d="M0 214 C40 176 96 168 150 190 C196 160 262 158 312 186 C366 168 430 178 480 214 L481 262 L0 262 Z" fill="#c8e6b8" stroke="none" />
      <path d="M0 214 C40 176 96 168 150 190 C196 160 262 158 312 186 C366 168 430 178 480 214" strokeWidth={2.4} />
    </>
  ),
  trees: (
    <>
      <path d="M0 226 C60 214 120 220 180 224 C260 214 340 222 400 218 C430 216 460 222 480 226 L481 500 L0 500 Z" fill="#a8d89a" stroke="none" />
      <path d="M0 226 C60 214 120 220 180 224 C260 214 340 222 400 218 C430 216 460 222 480 226" />
      <Tree x={58} y={236} k={1.12} />
      <Tree x={214} y={230} k={0.8} />
      <Tree x={258} y={236} k={0.98} />
      <Tree x={420} y={234} k={1.05} />
      <path d="M322 236 C318 222 330 214 340 218 C346 208 364 210 366 220 C378 220 380 234 372 236 Z" fill="#8cc68f" strokeWidth={2.6} />
      <g transform="translate(130 240)">
        <path d="M-22 0 v-12 M22 0 v-12" strokeWidth={3.4} />
        <path d="M-28 -12 h56 v-6 h-56 Z M-28 -22 h56 v-7 h-56 Z" fill="#c9966b" strokeWidth={2.4} />
      </g>
    </>
  ),
  path: (
    <>
      <path d="M0 262 C80 257 160 266 240 261 C320 257 400 265 480 262 L481 316 C400 321 320 311 240 317 C160 322 80 312 0 316 Z" fill="#ecd6bb" stroke="none" />
      <path d="M0 262 C80 257 160 266 240 261 C320 257 400 265 480 262 M480 316 C400 321 320 311 240 317 C160 322 80 312 0 316" strokeWidth={2.6} />
      <path d="M40 280 h20 M150 296 h26 M262 278 h18 M360 300 h24 M440 284 h16" stroke="#d3b48f" strokeWidth={2.4} />
      <ellipse cx="104" cy="302" rx="6" ry="3" fill="#dcc3a2" strokeWidth={1.8} />
      <ellipse cx="318" cy="288" rx="5" ry="2.6" fill="#dcc3a2" strokeWidth={1.8} />
      <Flower x={30} y={258} color="#f7b2c4" />
      <Flower x={196} y={257} color="#fff6ec" />
      <Flower x={210} y={260} color="#b9a4e6" />
      <Flower x={344} y={258} color="#f6cf5f" />
      <path d="M96 258 l4-8 4 8 M282 258 l3-7 3 7 M452 258 l4-8 4 8" stroke="#5f9a5c" strokeWidth={2.2} />
    </>
  ),
  front: (
    <>
      <Flower x={70} y={334} color="#f7b2c4" />
      <Flower x={88} y={338} color="#f6cf5f" />
      <Flower x={300} y={336} color="#b9a4e6" />
      <Flower x={420} y={334} color="#fff6ec" />
      <path d="M170 332 l5-10 5 10 M186 334 l4-8 4 8 M372 332 l5-10 5 10" stroke="#5f9a5c" strokeWidth={2.6} />
    </>
  ),
  // 방 그림판 아래라서 크게 보기에서만 보인다.
  near: (
    <>
      <path d="M0 452 C60 420 130 416 196 436 C262 412 340 410 400 432 C430 424 460 432 480 452 L481 500 L0 500 Z" fill="#8cc68f" stroke="none" />
      <path d="M0 452 C60 420 130 416 196 436 C262 412 340 410 400 432 C430 424 460 432 480 452" strokeWidth={2.6} />
      <g transform="translate(58 412) scale(1.5)">
        <Flower x={0} y={0} color="#fff6ec" />
        <Flower x={15} y={6} color="#f7b2c4" />
      </g>
      <g transform="translate(304 402) scale(1.5)">
        <Flower x={0} y={0} color="#f6cf5f" />
        <Flower x={-14} y={7} color="#b9a4e6" />
      </g>
      <path d="M150 384 l6-13 6 13 M168 387 l5-10 5 10 M226 412 l6-13 6 13 M402 380 l6-13 6 13 M420 384 l5-10 5 10" stroke="#5f9a5c" strokeWidth={2.8} />
      <path d="M96 372 h18 M352 366 h22 M250 366 h14" stroke="#8cc68f" strokeWidth={2.8} />
    </>
  ),
};

export const PARK_SKY: ReactNode = (
  <>
    <g data-part="rays">
      <path d="M300 26 v-9 M322 36 l7 -6 M331 58 h9 M322 80 l7 6 M278 36 l-7 -6 M269 58 h-9 M278 80 l-7 6 M300 90 v9" stroke="#e8a63a" strokeWidth={2.8} />
    </g>
    <circle cx="300" cy="58" r="20" fill="#ffd36b" />
    <path data-part="cloud" d="M40 60 c0-8 10-12 16-6 4-9 18-8 20 1 8-1 11 8 5 11 H44 c-5 0-6-3-4-6Z" fill="#ffffff" strokeWidth={2.6} />
    <path data-part="cloud-slow" d="M160 40 c0-6 8-9 12-4 3-7 14-6 15 1 6-1 8 6 4 8 H163 c-4 0-5-2-3-5Z" fill="#ffffff" strokeWidth={2.4} />
  </>
);

const everyStep = (gap: number) => Array.from({ length: Math.floor((RIGHT - LEFT) / gap) }, (_, i) => LEFT + gap / 2 + i * gap);
const STAGE_SEAMS = everyStep(64).map(x => `M${x} 380 V520`).join(" ");
const FOOTLIGHTS = everyStep(56);

/** 노래 들을 때의 무대. 커튼은 바람에 흔들리게 따로 이름을 단다 */
export const HALL: ReactNode = (
  <>
    <path d={`M${LEFT} 238 L-10 238 C80 234 280 236 370 240 L${RIGHT} 240 L${RIGHT} 362 L${LEFT} 362 Z`} fill="#b98a62" />
    <path d="M20 270 h80 M150 262 h70 M260 280 h80 M60 310 h70 M200 316 h90 M96 342 h84 M250 346 h70" stroke="#9c714d" strokeWidth={2.4} />
    {/* 무대 앞턱과 발밑 조명. 방 그림판 아래라서 크게 보기에서만 보인다. */}
    <path d={`M${LEFT} 358 H${RIGHT} V374 H${LEFT} Z`} fill="#d8ab80" />
    <path d={`M${LEFT} 374 H${RIGHT} V520 H${LEFT} Z`} fill="#8a5f41" />
    <path d={STAGE_SEAMS} stroke="#6d4931" strokeWidth={2.4} />
    {FOOTLIGHTS.map(x => (
      <path key={x} d={`M${x - 9} 358 C${x - 9} 344 ${x + 9} 344 ${x + 9} 358 Z`} fill="#ffe08a" strokeWidth={2.4} />
    ))}
    <path d={`M${LEFT} -170 L${RIGHT} -170 L${RIGHT} -4 L${LEFT} -4 Z`} fill="#c9524a" stroke="none" />
    <g data-part="curtain">
      <path d={`M${LEFT} -170 L-10 -170 C10 60 20 160 6 240 C-30 236 -120 238 ${LEFT} 242 Z`} fill="#d95f51" />
      <path d={`M${RIGHT} -170 L370 -170 C350 60 340 160 354 240 C390 236 480 238 ${RIGHT} 242 Z`} fill="#d95f51" />
      <path d="M-10 -170 C10 60 20 160 6 240 C30 236 50 238 66 244 C60 160 70 70 80 -170 Z" fill="#e8695a" />
      <path d="M370 -170 C350 60 340 160 354 240 C330 236 310 238 294 244 C300 160 290 70 280 -170 Z" fill="#e8695a" />
      <path d="M30 20 C34 90 36 160 28 236 M52 10 C52 80 50 160 50 238 M330 20 C326 90 324 160 332 236 M308 10 C308 80 310 160 310 238" stroke="#b9473c" strokeWidth={2.4} />
    </g>
    <path d={`M${LEFT} -4 H${RIGHT} V20 C${RIGHT - 60} 34 400 34 370 20 C350 34 330 34 312 20 C294 34 274 34 256 20 C238 34 218 34 200 20 C182 34 162 34 144 20 C126 34 106 34 88 20 C70 34 50 34 32 20 C20 34 0 34 -10 20 C-40 34 ${LEFT + 60} 34 ${LEFT} 20 Z`} fill="#c9524a" />
  </>
);
