import type { ReactNode } from "react";
import { STAGE_FLOOR_END, WALL_REACH } from "@/features/pet/stageView";
import { LEFT, RIGHT } from "./Scenery";

/** 자는 동안 캐릭터 뒤에 두는 머리판과 베개. 방 그림(360 x 330) 좌표고 침대 가운데가 x = 180이다 */
export const BED_BACK: ReactNode = (
  <>
    <path d="M84 326 L84 158 C84 128 126 116 180 116 C234 116 276 128 276 158 L276 326 Z" fill="#c9966b" />
    <path d="M100 250 L100 166 C100 144 134 134 180 134 C226 134 260 144 260 166 L260 250 Z" fill="#dcae86" strokeWidth={2.2} />
    <circle cx="84" cy="150" r="7" fill="#f6cf5f" strokeWidth={2.4} />
    <circle cx="276" cy="150" r="7" fill="#f6cf5f" strokeWidth={2.4} />
    <path d="M80 300 L82 240 C86 224 116 219 180 219 C244 219 274 224 278 240 L280 330 L80 330 Z" fill="#fff6ec" strokeWidth={2.4} />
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

/** 이불 아래 침대 발치. 방 그림판 아래라서 방이 화면 높이를 다 쓸 때만 보인다 */
export const BED_FOOT: ReactNode = (
  <>
    <ellipse cx="180" cy="384" rx="122" ry="8" fill="#30263c" fillOpacity={0.13} stroke="none" />
    <path d="M78 366 L79 384 L94 384 L95 366 M265 366 L266 384 L281 384 L282 366" fill="#b47f55" />
    <path d="M66 334 C104 330 256 330 294 334 C297 346 297 358 294 368 C256 371 104 371 66 368 C63 358 63 346 66 334 Z" fill="#c9966b" />
    <path d="M80 344 C116 341 244 341 280 344" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3} />
  </>
);

/**
 * 노래를 들을 때 앉는 의자. 바닥에 닿는 가운데가 (0, 0)이다.
 * 바닥의 불빛과 같이 조금 위에서 내려다본 모습이라, 앉는 면이 넓게 보이고 뒷다리는 앞다리보다 위에서 바닥에 닿는다
 */
export const CHAIR: ReactNode = (
  <g strokeWidth={3}>
    <path d="M-19 -40 L-20 -11 L-16 -11 L-14 -40 Z M19 -40 L20 -11 L16 -11 L14 -40 Z" fill="#a9784f" />
    <path d="M-24 -46 C-27 -72 -25 -94 -19 -100 C-10 -106 10 -106 19 -100 C25 -94 27 -72 24 -46 Z" fill="#c9966b" />
    <path d="M-18 -50 C-20 -70 -19 -86 -14 -91 C-7 -95 7 -95 14 -91 C19 -86 20 -70 18 -50 Z" fill="#f7b2c4" strokeWidth={2.2} />
    <path d="M12 -51 C14 -68 14 -84 9 -93 C11 -92.6 12.8 -92 14 -91 C19 -86 20 -70 18 -50 Z" fill="#dd93a8" stroke="none" />
    <path d="M-28 -30 L-29 3 L-24 3 L-22 -30 Z M28 -30 L29 3 L24 3 L22 -30 Z" fill="#b9875c" />
    <path d="M-24 -50 C-10 -53 10 -53 24 -50 L31 -34 C12 -30 -12 -30 -31 -34 Z" fill="#f7b2c4" />
    <path d="M-31 -34 C-12 -30 12 -30 31 -34 L30 -26 C12 -22 -12 -22 -30 -26 Z" fill="#dd93a8" />
  </g>
);

export const PARK_SKY: ReactNode = (
  <>
    <g data-part="rays">
      <path d="M300 26 v-9 M322 36 l7 -6 M331 58 h9 M322 80 l7 6 M278 36 l-7 -6 M269 58 h-9 M278 80 l-7 6 M300 90 v9" stroke="#ffe39a" strokeWidth={3.4} />
    </g>
    <circle cx="300" cy="58" r="25" fill="#ffe9ae" fillOpacity={0.55} stroke="none" />
    <circle cx="300" cy="58" r="19" fill="#ffd257" stroke="none" />
    <circle cx="295" cy="52" r="10" fill="#ffe894" stroke="none" />
    <path data-part="cloud" d="M40 60 c0-8 10-12 16-6 4-9 18-8 20 1 8-1 11 8 5 11 H44 c-5 0-6-3-4-6Z" fill="#ffffff" stroke="none" />
    <path data-part="cloud-slow" d="M160 40 c0-6 8-9 12-4 3-7 14-6 15 1 6-1 8 6 4 8 H163 c-4 0-5-2-3-5Z" fill="#ffffff" stroke="none" />
  </>
);

const everyStep = (gap: number) => Array.from({ length: Math.floor((RIGHT - LEFT) / gap) }, (_, i) => LEFT + gap / 2 + i * gap);
/** 무대 앞턱의 맨 아래와 막의 맨 위. 방이 화면을 다 채울 때 보이는 데까지 그린다 */
const HALL_END = STAGE_FLOOR_END + 20;
const HALL_TOP = -WALL_REACH - 10;
const STAGE_SEAMS = everyStep(64).map(x => `M${x} 380 V${HALL_END}`).join(" ");
const FOOTLIGHTS = everyStep(56);

/** 노래 들을 때의 무대. 커튼은 바람에 흔들리게 따로 이름을 단다 */
export const HALL: ReactNode = (
  <>
    <path d={`M${LEFT} 238 L-10 238 C80 234 280 236 370 240 L${RIGHT} 240 L${RIGHT} 362 L${LEFT} 362 Z`} fill="#b98a62" />
    <path d="M20 270 h80 M150 262 h70 M260 280 h80 M60 310 h70 M200 316 h90 M96 342 h84 M250 346 h70" stroke="#9c714d" strokeWidth={2.4} />
    {/* 무대 앞턱과 발밑 조명. 방 그림판 아래라서 방이 화면 높이를 다 쓸 때만 보인다. */}
    <path d={`M${LEFT} 358 H${RIGHT} V374 H${LEFT} Z`} fill="#d8ab80" />
    <path d={`M${LEFT} 374 H${RIGHT} V${HALL_END} H${LEFT} Z`} fill="#8a5f41" />
    <path d={STAGE_SEAMS} stroke="#6d4931" strokeWidth={2.4} />
    {FOOTLIGHTS.map(x => (
      <path key={x} d={`M${x - 9} 358 C${x - 9} 344 ${x + 9} 344 ${x + 9} 358 Z`} fill="#ffe08a" strokeWidth={2.4} />
    ))}
    <path d={`M${LEFT} ${HALL_TOP} L${RIGHT} ${HALL_TOP} L${RIGHT} -4 L${LEFT} -4 Z`} fill="#c9524a" stroke="none" />
    <g data-part="curtain">
      <path d={`M${LEFT} ${HALL_TOP} L-10 ${HALL_TOP} V-170 C10 60 20 160 6 240 C-30 236 -120 238 ${LEFT} 242 Z`} fill="#d95f51" />
      <path d={`M${RIGHT} ${HALL_TOP} L370 ${HALL_TOP} V-170 C350 60 340 160 354 240 C390 236 480 238 ${RIGHT} 242 Z`} fill="#d95f51" />
      <path d={`M-10 ${HALL_TOP} V-170 C10 60 20 160 6 240 C30 236 50 238 66 244 C60 160 70 70 80 -170 V${HALL_TOP} Z`} fill="#e8695a" />
      <path d={`M370 ${HALL_TOP} V-170 C350 60 340 160 354 240 C330 236 310 238 294 244 C300 160 290 70 280 -170 V${HALL_TOP} Z`} fill="#e8695a" />
      <path d="M30 20 C34 90 36 160 28 236 M52 10 C52 80 50 160 50 238 M330 20 C326 90 324 160 332 236 M308 10 C308 80 310 160 310 238" stroke="#b9473c" strokeWidth={2.4} />
    </g>
    <path d={`M${LEFT} -4 H${RIGHT} V20 C${RIGHT - 60} 34 400 34 370 20 C350 34 330 34 312 20 C294 34 274 34 256 20 C238 34 218 34 200 20 C182 34 162 34 144 20 C126 34 106 34 88 20 C70 34 50 34 32 20 C20 34 0 34 -10 20 C-40 34 ${LEFT + 60} 34 ${LEFT} 20 Z`} fill="#c9524a" />
  </>
);
