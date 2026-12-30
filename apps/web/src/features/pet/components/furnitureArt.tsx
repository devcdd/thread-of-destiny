import type { ReactNode } from "react";

/** 테두리를 두른 색 막대나 줄 */
const Rod = ({ d, color, width }: { d: string; color: string; width: number }) => (
  <>
    <path d={d} strokeWidth={width + 2.8} />
    <path d={d} stroke={color} strokeWidth={width} />
  </>
);
const HEART = "M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z";

/** 가랜드 깃발. [x, y, 기울기, 색] */
const PENNANTS = [
  [30, 20.4, 25, "#f7b2c4"],
  [61, 29.5, 10, "#f6cf5f"],
  [92, 32, 0, "#8fd0b4"],
  [127, 28.8, -8, "#8fb4e3"],
  [155, 22.3, -18, "#b9a4e6"],
  [205, 22.3, 18, "#f7b2c4"],
  [233, 28.8, 8, "#f6cf5f"],
  [268, 32, 0, "#8fd0b4"],
  [299, 29.5, -10, "#8fb4e3"],
  [330, 20.4, -25, "#b9a4e6"],
] as const;
/** 줄 전구. [x, y, 색] */
const BULBS = [
  [31.2, 20.5, "#ffd36b"],
  [61, 25, "#ffc48a"],
  [90.9, 22.1, "#ffe39a"],
  [149.6, 22.1, "#ffc48a"],
  [180, 25.5, "#ffd36b"],
  [210.7, 22.1, "#ffe39a"],
  [269.1, 22.1, "#ffd36b"],
  [299, 25, "#ffc48a"],
  [328.8, 20.5, "#ffe39a"],
] as const;

/**
 * 자리가 정해진 가구 그림. 방 그림(360 x 330) 좌표로 자리 기준점에 옮겨 둔다.
 * 바닥 가구는 밑변 가운데, 벽 가구는 가운데가 기준점이라 같은 자리 가구끼리 바꿔 놓아도 위치가 맞는다
 */
export const ZONE_FURNITURE_ART: Record<string, ReactNode> = {
  clock: (
    <g transform="translate(202 90)">
      <path d="M-21 -15 L-20 -31 C-19.6 -33.4 -17 -33.6 -15.4 -31.8 L-6 -23 Z M21 -15 L20 -31 C19.6 -33.4 17 -33.6 15.4 -31.8 L6 -23 Z" fill="#f7b2c4" />
      <path d="M-17.6 -20 L-17 -27.6 L-11 -22.4 Z M17.6 -20 L17 -27.6 L11 -22.4 Z" fill="#fbd3dd" strokeWidth={1.4} />
      <circle cx="0" cy="0" r="26" fill="#f7b2c4" />
      <path d="M-20 -9 C-17 -16 -11 -20.5 -4 -22" stroke="#ffffff" strokeWidth={2.6} strokeOpacity={0.85} />
      <circle cx="0" cy="0" r="19" fill="#fff6ec" strokeWidth={2.2} />
      <path d="M0 -15.5 v3 M0 15.5 v-3 M-15.5 0 h3 M15.5 0 h-3" stroke="#e8695a" strokeWidth={2.4} />
      <path d="M8 -13.6 v.1 M13.6 -8 v.1 M13.6 8 v.1 M8 13.6 v.1 M-8 13.6 v.1 M-13.6 8 v.1 M-13.6 -8 v.1 M-8 -13.6 v.1" stroke="#c9a9b4" strokeWidth={1.9} />
      <path data-part="hands" d="M0 0 L0 -10 M0 0 L7 4" strokeWidth={2.6} />
      <circle cx="0" cy="0" r="2.2" fill="#e8695a" strokeWidth={1.5} />
      <path d="M-10 22.6 L-1.4 26 L-9 32.4 C-12 31 -12.6 25.6 -10 22.6 Z M10 22.6 L1.4 26 L9 32.4 C12 31 12.6 25.6 10 22.6 Z" fill="#e8695a" strokeWidth={1.8} />
      <circle cx="0" cy="26.4" r="3" fill="#f2c14e" strokeWidth={1.6} />
    </g>
  ),
  mirror: (
    <g transform="translate(202 92)">
      <path d="M-13 -18 L0 -36 L13 -18" strokeWidth="2.2"/><circle cx="0" cy="-36" r="2" fill="#2d2b28"/><ellipse cx="0" cy="0" rx="23" ry="25" fill="#c9966b"/><ellipse cx="0" cy="0" rx="17.5" ry="19.5" fill="#dff0fb" strokeWidth="2.4"/><path d="M-9 -6 l7 -7 M-5 3 l12 -12" stroke="#ffffff" strokeWidth="2.6"/>
    </g>
  ),
  calendar: (
    <g transform="translate(202 90)">
      <path d="M-19 -22 C-7 -24 9 -24 25 -22 C27 -6 27 14 25 30 C9 32 -7 32 -19 30 Z" fill="#e6d8c8" strokeWidth={2} />
      <path d="M-24 -24 C-8 -26 8 -26 22 -24 C24 -8 24 12 22 25 L15 31 C2 31 -10 30 -24 28 C-26 12 -26 -8 -24 -24 Z" fill="#fffaf0" />
      <path d="M22 25 L15 31 C15 28 15 26 14 24 C17 25 20 25 22 25 Z" fill="#e6d8c8" strokeWidth={1.6} />
      <path d="M-24 -24 C-8 -26 8 -26 22 -24 L23 -10 C8 -11.6 -8 -11.6 -25.2 -10 Z" fill="#e8695a" />
      <path d="M-19 -20 C-10 -21 -2 -21.4 6 -21.3" stroke="#ffb7a8" strokeWidth={2} />
      {[-13, 11].map(x => (
        <g key={x}>
          <path d={`M${x} -30 v11`} strokeWidth={6} />
          <path d={`M${x} -30 v11`} stroke="#dfe4ee" strokeWidth={3} />
        </g>
      ))}
      <path d="M-17 -4 h.1 M-9 -4 h.1 M-1 -4 h.1 M7 -4 h.1 M15 -4 h.1 M-17 4 h.1 M15 4 h.1 M-17 12 h.1 M15 12 h.1 M-17 20 h.1 M-9 22 h.1 M-1 22 h.1 M7 22 h.1" stroke="#d8c5b4" strokeWidth={3.6} />
      <path d={HEART} transform="translate(-1 9) scale(0.82)" fill="#f7879f" strokeWidth={2.6} />
      <path d="M-7.6 5 C-7 2.6 -5.6 1.6 -4 1.4" stroke="#ffffff" strokeWidth={2} />
    </g>
  ),
  photos: (
    <g transform="translate(202 90)">
      <path d="M-50 -22 C-28 -8 28 -8 50 -22" strokeWidth="2.2"/><g transform="translate(-31 -15.5) rotate(-7)"><path d="M-11 0 h22 v27 h-22 Z" fill="#ffffff"/><rect x="-8" y="3" width="16" height="15" fill="#f7b2c4" strokeWidth="1.8"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(0 11.5) scale(0.42)" fill="#e8695a" strokeWidth="2.86"/><path d="M0 -3 v6" stroke="#e8695a" strokeWidth="3.6"/></g><g transform="translate(0 -11.5) rotate(3)"><path d="M-11 0 h22 v27 h-22 Z" fill="#ffffff"/><rect x="-8" y="3" width="16" height="15" fill="#cfe6f7" strokeWidth="1.8"/><circle cx="3" cy="9" r="3.2" fill="#ffd36b" strokeWidth="1.4"/><path d="M-8 15 c3 -4 6 -4 9 0" strokeWidth="1.4"/><path d="M0 -3 v6" stroke="#f6cf5f" strokeWidth="3.6"/></g><g transform="translate(31 -15.5) rotate(8)"><path d="M-11 0 h22 v27 h-22 Z" fill="#ffffff"/><rect x="-8" y="3" width="16" height="15" fill="#e3f4ec" strokeWidth="1.8"/><circle cx="-3" cy="10" r="2.6" fill="#fff6ec" strokeWidth="1.3"/><circle cx="3.4" cy="10.6" r="2.6" fill="#fff6ec" strokeWidth="1.3"/><path d="M0 -3 v6" stroke="#8fb4e3" strokeWidth="3.6"/></g><circle cx="-50" cy="-22" r="2.2" fill="#e8695a" strokeWidth="1.6"/><circle cx="50" cy="-22" r="2.2" fill="#e8695a" strokeWidth="1.6"/>
    </g>
  ),
  garland: (
    <g transform="translate(0 0)">
      <Rod d="M2 6 C34 26 62 32 92 32 C124 32 152 24 180 14 C208 24 236 32 268 32 C298 32 326 26 358 6" color="#fff6ec" width={1.6} />
      {PENNANTS.map(([x, y, turn, fill], index) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <path d="M-10.5 -1 C-4 .6 4 .6 10.5 -1 L1.6 21 C.8 22.8 -.8 22.8 -1.6 21 Z" fill={fill} strokeWidth={2.2} />
          <path d="M-10.5 -1 C-4 .6 4 .6 10.5 -1 L9 3 C4 4.4 -4 4.4 -9 3 Z" fill="#fff6ec" strokeWidth={1.6} />
          {index % 2 ? (
            <path d="M-3 9.4 h.1 M3 9.4 h.1 M0 14.6 h.1" stroke="#ffffff" strokeWidth={2.8} />
          ) : (
            <path d={HEART} transform="translate(0 9.6) scale(0.3)" fill="#ffffff" stroke="none" />
          )}
        </g>
      ))}
      {[[2, 6], [180, 14], [358, 6]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3.4" fill="#e8695a" strokeWidth={1.8} />
      ))}
    </g>
  ),
  lights: (
    <g transform="translate(0 0)">
      {BULBS.map(([x, y, fill]) => (
        <circle key={x} cx={x} cy={y + 11} r="12.5" fill={fill} opacity="0.35" stroke="none" />
      ))}
      <path d="M2 8 C40 30 82 30 120 12 C158 30 202 30 240 12 C278 30 320 30 358 8" strokeWidth={3} />
      <path d="M2 8 C40 30 82 30 120 12 C158 30 202 30 240 12 C278 30 320 30 358 8" stroke="#b98a62" strokeWidth={1.4} />
      {BULBS.map(([x, y, fill]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 3 C-7.4 5 -8 14.4 0 19.6 C8 14.4 7.4 5 0 3 Z" fill={fill} strokeWidth={1.9} />
          <path d="M-3 8.4 C-3.6 10 -3.4 12 -2.4 13.6" stroke="#ffffff" strokeWidth={2} />
          <path d="M-3.4 -1.4 C-1 -2.2 1 -2.2 3.4 -1.4 V4.4 C1 5.2 -1 5.2 -3.4 4.4 Z" fill="#c9966b" strokeWidth={1.6} />
        </g>
      ))}
      {[[2, 8], [120, 12], [240, 12], [358, 8]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.8" fill="#f2c14e" strokeWidth={1.6} />
      ))}
    </g>
  ),
  pendant: (
    <g transform="translate(204 0)">
      <path d="M0 -170 C1 -100 -1 -40 0 12" strokeWidth={2.2} />
      <path d="M-5 8 h10 l2 8 h-14 Z" fill="#f2c14e" strokeWidth={2} />
      <path d="M-10 37 C-10 48 10 48 10 37 Z" fill="#fff6c8" strokeWidth={2.2} />
      <path d="M-7 15 C-18 18 -26 27 -28 38 C-9 42 9 42 28 38 C26 27 18 18 7 15 C2 13.6 -2 13.6 -7 15 Z" fill="#f28b72" />
      <path d="M-21 32 C-19 26 -15 21.6 -10 19.6" stroke="#ffffff" strokeWidth={2.8} strokeOpacity={0.850} />
      <path d="M-28 38 C-9 42 9 42 28 38" stroke="#fff6ec" strokeWidth={3} />
      <path d="M-15 49 l-3 5 M0 52 v5 M15 49 l3 5" stroke="#f6cf5f" strokeWidth={2.4} />
    </g>
  ),
  hanging: (
    <g transform="translate(340 0)">
      <path d="M0 -170 L0 10" strokeWidth="2.4"/><circle cx="0" cy="10" r="2.6" fill="#f6cf5f" strokeWidth="1.6"/><path d="M0 11 L-14 36 M0 11 L14 36" stroke="#c9a27c" strokeWidth="2.4"/>
      <path d="M12 38 C23 46 25 60 20 78 M-12 38 C-23 44 -25 56 -20 68 M4 40 C8 52 6 60 9 68" stroke="#5f9a5c" strokeWidth="2.2"/>
      <path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-13 33) rotate(-70) scale(1.1)" fill="#7fb77c" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(13 33) rotate(70) scale(1.1)" fill="#7fb77c" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-7 30) rotate(-35) scale(1.2)" fill="#8cc68f" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(8 30) rotate(35) scale(1.2)" fill="#8cc68f" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(0 29) rotate(0) scale(1.25)" fill="#9ccf9a" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-11 36) rotate(-110) scale(1)" fill="#9ccf9a" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(11 36) rotate(110) scale(1)" fill="#9ccf9a" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-3 35) rotate(-20) scale(1)" fill="#b3dcaa" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(5 35) rotate(24) scale(1)" fill="#a9d8a2" strokeWidth="1.5"/>
      <path d="M-15.4 35 C-5 33 5 33 15.4 35 C15.6 45 11.4 52 7 54.4 C2 56 -2 56 -7 54.4 C-11.4 52 -15.6 45 -15.4 35 Z" fill="#fff6ec"/><path d="M-14 41.4 C-5 43.6 5 43.6 14 41.4 M-12 47.4 C-5 49.4 5 49.4 12 47.4" stroke="#e8695a" strokeWidth="2.2"/><path d="M-9 44.6 v.1 M-3 45.6 v.1 M3 45.6 v.1 M9 44.6 v.1" stroke="#f6cf5f" strokeWidth="2.4"/>
      <path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(21 50) rotate(120) scale(1)" fill="#9ccf9a" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(23 60) rotate(200) scale(1)" fill="#8cc68f" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(22 70) rotate(130) scale(1)" fill="#a9d8a2" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(20 78) rotate(180) scale(1.1)" fill="#8cc68f" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-22 48) rotate(-120) scale(1)" fill="#9ccf9a" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-24 58) rotate(-200) scale(1)" fill="#8cc68f" strokeWidth="1.5"/><path d="M0 0 C-5 -2 -7 -7 -4 -10 C-2.6 -11.4 -.8 -10.8 0 -9.4 C.8 -10.8 2.6 -11.4 4 -10 C7 -7 5 -2 0 0 Z" transform="translate(-20 68) rotate(-175) scale(1.1)" fill="#a9d8a2" strokeWidth="1.5"/>
    </g>
  ),
  beanbag: (
    <g transform="translate(56 300)">
      <path d="M-43 -6 C-52 -24 -40 -44 -20 -51 C-13 -54 -8 -58 1 -58 C10 -58 15 -54 22 -51 C42 -44 53 -24 44 -6 C36 3 -35 3 -43 -6 Z" fill="#b9a4e6"/>
      <path d="M-7 -56 C-10 -51 -15 -47 -21 -45 M1 -57 C1 -52 1 -49 0 -46 M9 -56 C12 -51 17 -47 23 -45" stroke="#967fcd" strokeWidth="1.8"/>
      <path d="M-31 -30 C-17 -17 19 -17 33 -31 M-39 -15 C-36 -9 -31 -6 -25 -6 M40 -16 C38 -10 33 -6 27 -6 M-9 -9 C-2 -7 8 -7 15 -9" stroke="#967fcd" strokeWidth="2"/>
      <path d="M-34 -33 C-30 -40 -25 -43 -19 -45" stroke="#e0d5fb" strokeWidth="3"/>
      <path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(1 -34) scale(0.66)" fill="#f7b2c4" strokeWidth="3"/>
    </g>
  ),
  turntable: (
    <g transform="translate(56 300)">
      <Rod d="M-29 1 l3 -13 M29 1 l-3 -13" color="#b98055" width={3} />
      <path d="M-38 -11 C-39 -24 -39 -37 -37 -48 L37 -48 C39 -37 39 -24 38 -11 C13 -9 -13 -9 -38 -11 Z" fill="#c9966b" />
      <path d="M-33 -15 V-43 H-5 V-15 Z" fill="#6f4630" strokeWidth={2} />
      {([[-30, 24, "#e8695a"], [-25.4, 26, "#f6cf5f"], [-20.8, 23, "#8fb4e3"], [-16.2, 25.5, "#8fd0b4"], [-11.6, 24, "#f7b2c4"]] as const).map(([x, tall, fill]) => (
        <path key={x} d={`M${x - 1.9} -15.6 V${-15.6 - tall} H${x + 1.9} V-15.6 Z`} fill={fill} strokeWidth={1.4} />
      ))}
      <path d="M0 -15 V-43 H33 V-15 Z" fill="#b98055" strokeWidth={2} />
      <circle cx="16.5" cy="-29" r="11.6" fill="#fff6ec" strokeWidth={2} />
      <circle cx="16.5" cy="-29" r="7.6" fill="#6b5a68" strokeWidth={1.7} />
      <circle cx="16.5" cy="-29" r="2.8" fill="#f2c14e" strokeWidth={1.3} />
      <path d="M11.5 -31 C12.2 -33 13.6 -34.2 15.4 -34.6" stroke="#c9bccb" strokeWidth={1.7} />
      <path d="M-30 -58 C-32 -68 -31 -80 -28 -88 L28 -88 C31 -80 32 -68 30 -58 Z" fill="#f7b2c4" />
      <path d="M-24 -62 C-25 -70 -24.6 -77 -23 -83 L23 -83 C24.6 -77 25 -70 24 -62 Z" fill="#fbd3dd" strokeWidth={1.7} />
      <path d={HEART} transform="translate(0 -72) scale(0.5)" fill="#ffffff" stroke="none" />
      <path d="M-33 -48 L-31 -59 L31 -59 L33 -48 Z" fill="#fff6ec" />
      <ellipse cx="-6" cy="-57" rx="20" ry="6" fill="#4a4152" strokeWidth={2} />
      <path d="M-20 -58 C-16 -60.6 -11 -61.4 -6 -61.4 M8 -56 C4 -53.6 -1 -52.8 -6 -52.8" stroke="#9a8ea6" strokeWidth={1.2} />
      <ellipse cx="-6" cy="-57" rx="6.4" ry="2" fill="#e8695a" strokeWidth={1.2} />
      <Rod d="M23 -62 L22 -55 L9 -55.6" color="#dfe4ee" width={1.7} />
      <circle cx="23" cy="-63" r="3.2" fill="#f2c14e" strokeWidth={1.6} />
      <path d="M38 -80 v-14 l9 -3 v14" strokeWidth={2.4} />
      <ellipse cx="35.4" cy="-80" rx="3.6" ry="2.8" fill="#b9a4e6" strokeWidth={1.5} />
      <ellipse cx="44.4" cy="-83" rx="3.6" ry="2.8" fill="#b9a4e6" strokeWidth={1.5} />
      <path d="M-37 -90 v-12 l6 2.4" strokeWidth={2.4} />
      <ellipse cx="-39.6" cy="-90" rx="3.6" ry="2.8" fill="#f7b2c4" strokeWidth={1.5} />
    </g>
  ),
  fishbowl: (
    <g transform="translate(56 300)">
      <path d="M-20 0 L-15 -32 M20 0 L15 -32 M-17.5 -14 H17.5" strokeWidth="3.4"/><path d="M-24 -31 C-10 -29 10 -29 24 -31 L23 -37 C10 -39 -10 -39 -23 -37 Z" fill="#c9966b"/><path d="M-12 -82 C-30 -78 -34 -54 -24 -44 C-14 -38 14 -38 24 -44 C34 -54 30 -78 12 -82 Z" fill="#eef7fd"/><path d="M-28.5 -66 C-18 -70 -8 -62 2 -66 C12 -70 21 -63 28.5 -66 C30 -57 29 -50 24 -44 C14 -38 -14 -38 -24 -44 C-29 -50 -30 -57 -28.5 -66 Z" fill="#a9d4f2" strokeWidth="2"/><path d="M15 -42 c0 -6 3 -9 2 -15 M19 -42 c1 -4 4 -6 5 -10" stroke="#5f9a5c" strokeWidth="2.4"/><g data-part="fish"><path d="M-11 -54 C-14 -59 -19 -60.4 -20 -59 C-19 -56 -18.6 -55 -18 -54 C-18.6 -53 -19 -52 -20 -49 C-19 -47.6 -14 -49 -11 -54 Z M-6 -58.4 C-4 -62 1 -61 1 -58 Z" fill="#f28b62" strokeWidth="1.5"/><path d="M-13 -54 C-8 -60.6 3 -60 6 -54 C3 -48 -8 -47.4 -13 -54 Z" fill="#f28b62" strokeWidth="1.7"/><path d="M-9 -52 C-4 -48.8 1 -49.4 4 -52.4" stroke="#ffd9b8" strokeWidth="1.8"/><circle cx="1.6" cy="-55.2" r="1.5" fill="#2d2b28" stroke="none"/><circle cx="1.1" cy="-55.8" r="0.6" fill="#ffffff" stroke="none"/></g><circle cx="9" cy="-61" r="1.6" fill="#ffffff" strokeWidth="1.2"/><circle cx="12" cy="-70" r="2" fill="#ffffff" strokeWidth="1.2"/><ellipse cx="0" cy="-82" rx="13" ry="3.2" fill="#eef7fd" strokeWidth="2.6"/>
    </g>
  ),
  easel: (
    <g transform="translate(56 300)">
      <Rod d="M0 -12 L0 -100" color="#a9714a" width={4} />
      <Rod d="M-25 0 L-7 -99 M25 0 L7 -99" color="#c9966b" width={4.6} />
      <path d="M-29 -95 C-11 -97 11 -97 29 -95 C30 -74 30 -54 29 -35 C11 -33 -11 -33 -29 -35 C-30 -54 -30 -74 -29 -95 Z" fill="#fffaf0" />
      <path d="M-25 -91 C-9 -92.6 9 -92.6 25 -91 C26 -73 26 -56 25 -39 C9 -37.4 -9 -37.4 -25 -39 C-26 -56 -26 -73 -25 -91 Z" fill="#bfe2f7" strokeWidth={1.7} />
      <circle cx="12" cy="-79" r="6" fill="#ffd36b" strokeWidth={1.7} />
      <path d="M-20 -77 c-2 -5 5 -7 6 -3 c4 -2 7 3 3 5 h-8 c-1 0 -1 -1 -1 -2 Z" fill="#ffffff" strokeWidth={1.3} />
      <path d="M-25.6 -54 C-17 -68 -8 -68 1 -57 C7 -66 17 -66 25.6 -55 L25 -39 C9 -37.4 -9 -37.4 -25 -39 Z" fill="#a9dba0" strokeWidth={1.7} />
      <path d="M-25.4 -46 C-14 -53 6 -53 25.4 -45 L25 -39 C9 -37.4 -9 -37.4 -25 -39 Z" fill="#7fc48a" strokeWidth={1.5} />
      <path d="M-6 -50 v-5 M4 -47 v-5 M14 -48 v-5" stroke="#4f9a62" strokeWidth={1.7} />
      <circle cx="-6" cy="-57" r="2.8" fill="#f7879f" strokeWidth={1.3} />
      <circle cx="4" cy="-54" r="2.8" fill="#f6cf5f" strokeWidth={1.3} />
      <circle cx="14" cy="-55" r="2.8" fill="#e8695a" strokeWidth={1.3} />
      <Rod d="M-33 -31 H33" color="#c9966b" width={5} />
      <path d="M-29 -32.4 H6" stroke="#f0d2a8" strokeWidth={1.5} />
      <Rod d="M-9 -100 H9" color="#c9966b" width={5} />
      <path d="M-24 -34 v-6 M-19 -34 v-8" strokeWidth={4.6} />
      <path d="M-24 -34 v-6" stroke="#8fb4e3" strokeWidth={2.2} />
      <path d="M-19 -34 v-8" stroke="#f7b2c4" strokeWidth={2.2} />
      <path d="M22 -2 C18 -9 26 -14 36 -13 C48 -12 51 -4 44 -1 C40 1 38 -2 35 -.6 C31 2 25 2 22 -2 Z" fill="#e8b97a" strokeWidth={2.2} />
      <circle cx="27" cy="-6" r="2.4" fill="#e8695a" strokeWidth={1.2} />
      <circle cx="33" cy="-9" r="2.4" fill="#f6cf5f" strokeWidth={1.2} />
      <circle cx="39.6" cy="-8.6" r="2.4" fill="#8fb4e3" strokeWidth={1.2} />
      <circle cx="43.6" cy="-4.6" r="2.2" fill="#8fd0b4" strokeWidth={1.2} />
    </g>
  ),
  tree: (
    <g transform="translate(56 300)">
      <path d="M-5 -20 V-8 H5 V-20 Z" fill="#8a5a3c" strokeWidth="2"/><path d="M-14 0 C-16 -5 -16 -9 -13.6 -14 C-5 -12.4 5 -12.4 13.6 -14 C16 -9 16 -5 14 0 C5 1.8 -5 1.8 -14 0 Z" fill="#e8695a"/><path d="M-14.6 -8 C-5 -6.4 5 -6.4 14.6 -8" stroke="#f6cf5f" strokeWidth="2.6"/>
      <path d="M0 -64 C-8.8 -45.1 -24 -28 -40 -19 q5.71 5 11.42 0 q5.71 5.72 11.42 0 q5.71 4.39 11.42 0 q5.71 4.77 11.42 0 q5.71 5.79 11.42 0 q5.71 4.56 11.42 0 q5.71 4.57 11.42 0 C24 -28 8.8 -45.1 0 -64 Z" fill="#5f9f6c"/><path d="M0 -90 C-7.26 -71.52 -19.8 -55 -33 -46 q5.5 5 11 0 q5.5 5.72 11 0 q5.5 4.39 11 0 q5.5 4.77 11 0 q5.5 5.79 11 0 q5.5 4.56 11 0 C19.8 -55 7.26 -71.52 0 -90 Z" fill="#6fb07a"/><path d="M0 -116 C-5.5 -98.78 -15 -84 -25 -75 q5 5 10 0 q5 5.72 10 0 q5 4.39 10 0 q5 4.77 10 0 q5 5.79 10 0 C15 -84 5.5 -98.78 0 -116 Z" fill="#84c48c"/>
      <path d="M-2.1 -104 L-3.6 -97 M2.3 -104 L4 -97 M-7.7 -90 L-11.2 -82 M-1.8 -91 L-2.6 -83 M7 -91 L10.3 -83 M-5 -72 L-7.9 -64 M4.6 -73 L7.5 -65 M-11.6 -62 L-15.8 -55 M-3.6 -60 L-5 -52 M5.1 -61 L7.2 -53 M12 -62 L16.2 -55 M-7.7 -43 L-11.7 -35 M0.6 -43 L1 -35 M8 -43 L12 -35 M-17.4 -33 L-22.3 -27 M8.6 -31 L11.4 -24 M17.4 -33 L22.3 -27" stroke="#b9e0b0" strokeWidth="1.8" strokeOpacity="0.6"/>
      <path d="M-13.4 -87 C-5.4 -79 5.4 -79 13.4 -88 M-18.2 -58 C-7.3 -48 7.3 -48 18.2 -59 M-23.3 -30 C-9.3 -19 9.3 -19 23.3 -31" stroke="#f6cf5f" strokeWidth="2.6"/>
      <circle cx="-19.4" cy="-24" r="4" fill="#e8695a" strokeWidth="1.6"/><path d="M-21 -25.6 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="1" cy="-21.6" r="4" fill="#f6cf5f" strokeWidth="1.6"/><path d="M-0.6000000000000001 -23.2 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="18.6" cy="-25" r="4" fill="#f7b2c4" strokeWidth="1.6"/><path d="M17 -26.6 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="-7.3" cy="-39" r="3.2" fill="#8fb4e3" strokeWidth="1.6"/><path d="M-8.58 -40.3 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="-12.7" cy="-52" r="4" fill="#8fb4e3" strokeWidth="1.6"/><path d="M-14.299999999999999 -53.6 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="7.8" cy="-51.4" r="4" fill="#e8695a" strokeWidth="1.6"/><path d="M6.199999999999999 -53.0 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="4.3" cy="-67" r="3.2" fill="#f7b2c4" strokeWidth="1.6"/><path d="M3.0199999999999996 -68.3 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="-5.5" cy="-81.4" r="4" fill="#f6cf5f" strokeWidth="1.6"/><path d="M-7.1 -83.0 v.1" stroke="#ffffff" strokeWidth="1.8"/><circle cx="2.5" cy="-97" r="3" fill="#e8695a" strokeWidth="1.6"/><path d="M1.2999999999999998 -98.2 v.1" stroke="#ffffff" strokeWidth="1.8"/>
      <path d="M0 -134 C2 -131 2.6 -126 4 -124.6 C6 -124 11 -124.6 13 -123 C13 -120.6 7.6 -118 7.4 -116 C7.4 -114 10 -109 8.6 -107.4 C6 -107 2.4 -111 0 -111 C-2.4 -111 -6 -107 -8.6 -107.4 C-10 -109 -7.4 -114 -7.4 -116 C-7.6 -118 -13 -120.6 -13 -123 C-11 -124.6 -6 -124 -4 -124.6 C-2.6 -126 -2 -131 0 -134 Z" fill="#ffd968" strokeWidth="2"/>
      <path d="M-37 0 L-36 -14 H-19 L-18 0 C-24 1.4 -31 1.4 -37 0 Z" fill="#f6cf5f" strokeWidth="2.2"/><path d="M-27.5 0 v-14 M-36.6 -8 h18" stroke="#e8695a" strokeWidth="2.6"/><path d="M-27.5 -14 C-33 -22 -38 -18 -34 -15 Z M-27.5 -14 C-22 -22 -17 -18 -21 -15 Z" fill="#e8695a" strokeWidth="1.5"/>
      <path d="M17 0 L18 -18 H36 L37 0 C31 1.4 23 1.4 17 0 Z" fill="#f7b2c4" strokeWidth="2.2"/><path d="M27 0 v-18 M17.6 -10 h19" stroke="#8fb4e3" strokeWidth="2.6"/><path d="M27 -18 C21 -26 16 -22 20 -19 Z M27 -18 C33 -26 38 -22 34 -19 Z" fill="#8fb4e3" strokeWidth="1.5"/>
    </g>
  ),
  moon: (
    <g transform="translate(56 300)">
      <circle cx="0" cy="-64" r="29" fill="#fff3b8" opacity="0.6" stroke="none" />
      <Rod d="M-15 -31 L-18 0 M15 -31 L18 0 M0 -29 V-3" color="#e8b97a" width={3} />
      <path d="M-25 -34 C-9 -39 9 -39 25 -34 C26 -31 25 -29 24 -28 C8 -24 -8 -24 -24 -28 C-25 -29 -26 -31 -25 -34 Z" fill="#e8b97a" strokeWidth={2.4} />
      <path d="M-25 -34 C-9 -39 9 -39 25 -34 C9 -29.6 -9 -29.6 -25 -34 Z" fill="#fff6ec" strokeWidth={2} />
      <path d="M-10 -35 C-9 -40 -6 -42 0 -42 C6 -42 9 -40 10 -35 C4 -33.4 -4 -33.4 -10 -35 Z" fill="#c9966b" strokeWidth={2.2} />
      <path d="M11 -88 C-2 -92 -19 -83 -19 -65 C-19 -48 -3 -38 12 -43 C17 -44.6 20 -48 18.6 -49 C6 -46 -4 -54 -4 -66 C-4 -77 3 -83 11 -85 C13.6 -86 13 -87.4 11 -88 Z" fill="#ffe9a0" strokeWidth={2.4} />
      <path d="M-14.6 -66 C-14 -74 -10 -80 -4 -83" stroke="#ffffff" strokeWidth={2.6} />
      <path d="M-12.6 -61 C-11.4 -59.4 -9.4 -59.4 -8.2 -61" strokeWidth={1.7} />
      <path d="M-14.6 -56.6 h.1" stroke="#ffab9c" strokeWidth={3.4} />
      <path d="M-7.6 -54.6 C-6.4 -53.6 -5.2 -53.8 -4.4 -54.8" strokeWidth={1.4} />
      {([[-25, -84, 0.62], [24, -54, 0.5], [20, -90, 0.44]] as const).map(([x, y, k]) => (
        <path key={x} d="M0 -10 l3 6.4 7 .8 -5.2 4.7 1.5 6.9 -6.3 -3.6 -6.3 3.6 1.5 -6.9 -5.2 -4.7 7 -.8 Z" transform={`translate(${x} ${y}) scale(${k})`} fill="#f6cf5f" strokeWidth={1.7 / k} />
      ))}
    </g>
  ),
  sofa: (
    <g transform="translate(294 300)">
      <path d="M-42 -9 L-45 0 L-38 0 L-35 -9 Z M42 -9 L45 0 L38 0 L35 -9 Z" fill="#c9966b" strokeWidth="2.4"/>
      <path d="M-41 -28 C-46 -50 -42 -66 -30 -69 C-20 -72 -8 -71 0 -68 C8 -71 20 -72 30 -69 C42 -66 46 -50 41 -28 Z" fill="#f2a3b8"/>
      <path d="M-36 -32 C-40 -48 -37 -62 -28 -64.5 C-18 -67 -6 -66 -1.5 -62 C-0.5 -52 -0.5 -42 -1.5 -32 Z" fill="#f7b2c4" strokeWidth="2.4"/>
      <path d="M36 -32 C40 -48 37 -62 28 -64.5 C18 -67 6 -66 1.5 -62 C0.5 -52 0.5 -42 1.5 -32 Z" fill="#f7b2c4" strokeWidth="2.4"/>
      <path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(-22 -42) rotate(-8) scale(0.92)" fill="#e8695a" strokeWidth="2.6"/>
      <path d="M11 -52 C17 -55 25 -56 31 -54 C33 -47 32 -40 30 -34 C23 -32 16 -32 10 -34 C9 -40 9 -46 11 -52 Z" transform="rotate(7 20 -43)" fill="#f6cf5f" strokeWidth="2.4"/>
      <path d="M13 -49 C18 -51 25 -52 29 -50.5" transform="rotate(7 20 -43)" stroke="#fff3c4" strokeWidth="2"/>
      <path d="M-38 -8 C-40 -18 -39 -27 -35 -32 C-24 -35.5 -8 -35 -0.5 -31.5 C0.8 -24 0.8 -15 -0.5 -8 C-12 -5.5 -28 -5.5 -38 -8 Z" fill="#fcd0dc"/>
      <path d="M38 -8 C40 -18 39 -27 35 -32 C24 -35.5 8 -35 0.5 -31.5 C-0.8 -24 -0.8 -15 0.5 -8 C12 -5.5 28 -5.5 38 -8 Z" fill="#fcd0dc"/>
      <path d="M-34 -19 C-24 -16.5 -10 -16.5 -1 -19 M34 -19 C24 -16.5 10 -16.5 1 -19" strokeWidth="1.8" strokeOpacity="0.45"/>
      <path d="M-56 -8 C-60 -24 -60 -38 -55 -45 C-50 -51 -39 -50 -36 -42 C-34 -31 -34 -18 -36 -7 C-42 -4.5 -51 -5 -56 -8 Z" fill="#f2a3b8"/>
      <path d="M56 -8 C60 -24 60 -38 55 -45 C50 -51 39 -50 36 -42 C34 -31 34 -18 36 -7 C42 -4.5 51 -5 56 -8 Z" fill="#f2a3b8"/>
      <circle cx="-46" cy="-38" r="6.5" fill="#f7b2c4" strokeWidth="2.2"/><circle cx="46" cy="-38" r="6.5" fill="#f7b2c4" strokeWidth="2.2"/>
      <circle cx="-46" cy="-38" r="1.9" fill="#e8695a" strokeWidth="1.4"/><circle cx="46" cy="-38" r="1.9" fill="#e8695a" strokeWidth="1.4"/>
    </g>
  ),
  tea: (
    <g transform="translate(300 300)">
      {([[-42, "#f7b2c4", "#fbd3dd"], [42, "#8fb4e3", "#c3d8f2"]] as const).map(([x, fill, light]) => (
        <g key={x}>
          <path d={`M${x - 14} -5 C${x - 15} -11 ${x + 15} -11 ${x + 14} -5 C${x + 15} 2 ${x - 15} 2 ${x - 14} -5 Z`} fill={fill} strokeWidth={2.2} />
          <path d={`M${x - 9} -7 C${x - 5} -8.4 ${x + 2} -8.6 ${x + 6} -8`} stroke={light} strokeWidth={2.2} />
          <circle cx={x} cy="-4.4" r="1.4" fill={light} stroke="none" />
        </g>
      ))}
      <Rod d="M-25 -22 L-28 0 M25 -22 L28 0" color="#b98055" width={3.4} />
      <path d="M-40 -31 C-40 -25 -40 -24 -39 -23 C-20 -15 20 -15 39 -23 C40 -24 40 -25 40 -31 Z" fill="#c9966b" />
      <path d="M-40 -31 C-22 -40 22 -40 40 -31 C22 -22.6 -22 -22.6 -40 -31 Z" fill="#fff6ec" />
      <path d="M-20 -31 C-10 -35 10 -35 20 -31 C10 -27 -10 -27 -20 -31 Z" fill="#fbd3dd" strokeWidth={1.5} />
      <path d="M8 -40 C15 -40 14 -46 19 -48 L20.6 -45 C18 -42 15 -36 8 -35 Z" fill="#ffffff" strokeWidth={1.9} />
      <path d="M-8.6 -45 C-17 -46 -17 -34 -8 -35" strokeWidth={4.6} />
      <path d="M-8.6 -45 C-17 -46 -17 -34 -8 -35" stroke="#ffffff" strokeWidth={2} />
      <path d="M-9 -31 C-13 -39 -9 -48 0 -48 C9 -48 13 -39 9 -31 C4 -29.4 -4 -29.4 -9 -31 Z" fill="#ffffff" strokeWidth={2.2} />
      <path d="M-7 -46.4 C-6 -51 6 -51 7 -46.4 C3 -45 -3 -45 -7 -46.4 Z" fill="#f7b2c4" strokeWidth={1.8} />
      <circle cx="0" cy="-51.6" r="2.2" fill="#e8695a" strokeWidth={1.4} />
      <path d={HEART} transform="translate(0 -38) scale(0.32)" fill="#f7879f" stroke="none" />
      {([[-25, "#f7b2c4", 1], [25, "#8fb4e3", -1]] as const).map(([x, fill, side]) => (
        <g key={x}>
          <ellipse cx={x} cy="-30" rx="9" ry="2.8" fill="#ffffff" strokeWidth={1.7} />
          <path d={`M${x - side * 6} -40 c${-side * 6} 0 ${-side * 6} 7 ${side * 1.5} 6.6`} strokeWidth={2.2} />
          <path d={`M${x - 7} -42 C${x - 7} -35 ${x - 4.5} -31 ${x} -31 C${x + 4.5} -31 ${x + 7} -35 ${x + 7} -42 Z`} fill={fill} strokeWidth={2} />
          <ellipse cx={x} cy="-42" rx="7" ry="1.9" fill="#b9774a" strokeWidth={1.6} />
          <path d={`M${x - 4} -37.6 c.4 1.6 1 2.8 2 3.6`} stroke="#ffffff" strokeWidth={1.6} />
        </g>
      ))}
      <path data-part="steam" d="M-25 -47 c-2.4 -3.4 2.4 -5.4 0 -9 M25 -47 c-2.4 -3.4 2.4 -5.4 0 -9" strokeWidth={1.7} strokeOpacity={0.6} />
    </g>
  ),
  teddy: (
    <g transform="translate(300 300)">
      <circle cx="-15.4" cy="-59" r="8" fill="#d9a877"/><circle cx="15.4" cy="-59" r="8" fill="#d9a877"/><circle cx="-15.4" cy="-58.6" r="4" fill="#f7c9b4" stroke="none"/><circle cx="15.4" cy="-58.6" r="4" fill="#f7c9b4" stroke="none"/>
      <path d="M-18 -5 C-24 -17 -20 -32 -8 -36 L8 -36 C20 -32 24 -17 18 -5 C8 -1 -8 -1 -18 -5 Z" fill="#d9a877"/><path d="M-11 -17 C-11 -26 11 -26 11 -17 C11 -7 -11 -7 -11 -17 Z" fill="#f6dcbc" strokeWidth="2"/><path d="M0 -23 v2 M0 -18 v2 M0 -13 v2" stroke="#d3a984" strokeWidth="1.6"/>
      <ellipse cx="-21" cy="-22" rx="6.4" ry="10.4" transform="rotate(25 -21 -22)" fill="#d9a877"/><ellipse cx="21" cy="-22" rx="6.4" ry="10.4" transform="rotate(-25 21 -22)" fill="#d9a877"/>
      <ellipse cx="-16" cy="-6" rx="10" ry="8" fill="#d9a877"/><ellipse cx="16" cy="-6" rx="10" ry="8" fill="#d9a877"/><ellipse cx="-17" cy="-5" rx="4.4" ry="3.6" fill="#f7c9b4" stroke="none"/><ellipse cx="17" cy="-5" rx="4.4" ry="3.6" fill="#f7c9b4" stroke="none"/><path d="M-22 -9.6 v.1 M-17 -11 v.1 M-12 -9.6 v.1 M22 -9.6 v.1 M17 -11 v.1 M12 -9.6 v.1" stroke="#f7c9b4" strokeWidth="2.4"/>
      <path d="M-20.6 -46 C-20.6 -58 -11 -63.6 0 -63.6 C11 -63.6 20.6 -58 20.6 -46 C20.6 -35 11 -29.6 0 -29.6 C-11 -29.6 -20.6 -35 -20.6 -46 Z" fill="#d9a877"/>
      <path d="M-9 -40.6 C-9 -47 9 -47 9 -40.6 C8.4 -34 -8.4 -34 -9 -40.6 Z" fill="#f6dcbc" strokeWidth="1.9"/><path d="M-3.4 -44 C-3 -46 3 -46 3.4 -44 C3 -41.4 -3 -41.4 -3.4 -44 Z" fill="#5a3d30" strokeWidth="1.2"/><path d="M0 -42 v2 M-3 -38.6 c1 1.4 2.6 1.4 3 -.6 c.4 2 2 2 3 .6" strokeWidth="1.4"/>
      <ellipse cx="-9.4" cy="-49" rx="2.7" ry="3.13" fill="#2d2b28" stroke="none"/><circle cx="-10.21" cy="-50.22" r="1.08" fill="#ffffff" stroke="none"/><ellipse cx="9.4" cy="-49" rx="2.7" ry="3.13" fill="#2d2b28" stroke="none"/><circle cx="8.59" cy="-50.22" r="1.08" fill="#ffffff" stroke="none"/><ellipse cx="-14.4" cy="-43" rx="3" ry="1.9" fill="#f79aa6" opacity="0.65" stroke="none"/><ellipse cx="14.4" cy="-43" rx="3" ry="1.9" fill="#f79aa6" opacity="0.65" stroke="none"/>
      <path d="M0 -30 C-4 -36 -11 -37 -12 -34 C-13 -30 -13 -27 -11 -25 C-8 -24 -3 -26 0 -30 Z M0 -30 C4 -36 11 -37 12 -34 C13 -30 13 -27 11 -25 C8 -24 3 -26 0 -30 Z" fill="#e8695a" strokeWidth="1.9"/><circle cx="0" cy="-30.4" r="3" fill="#f0806f" strokeWidth="1.7"/>
    </g>
  ),
  cat: (
    <g transform="translate(300 300)">
      <path d="M-39 -8 C-41 -1 -30 3 0 3 C30 3 41 -1 39 -8 C39 -14 -39 -14 -39 -8 Z" fill="#7ba4d8"/><path d="M-37 -10 C-37 -18 -20 -20 0 -20 C20 -20 37 -18 37 -10 C35 -3 -35 -3 -37 -10 Z" fill="#a4c4ec" strokeWidth="2.2"/>
      <g data-part="tail"><path d="M22 -14 C39 -8 45 -22 36 -31" strokeWidth="10.4"/><path d="M22 -14 C39 -8 45 -22 36 -31" stroke="#ffffff" strokeWidth="6.2"/><path d="M39.6 -26 C38.6 -28.6 37.4 -30 36 -31" stroke="#f2b872" strokeWidth="6.2"/></g>
      <path d="M-20 -10 C-24 -28 -8 -38 9 -36.4 C25 -35 34 -23 30 -11 C25 -4.6 -14 -4.6 -20 -10 Z" fill="#ffffff"/>
      <path d="M6 -36.2 C18 -36 28 -28 30.6 -18 C22 -16 9 -24 6 -36.2 Z" fill="#f2b872" stroke="none"/><path d="M12 -8 C8 -17 17 -25 26 -20" strokeWidth="1.8"/>
      <path d="M-20 -10 C-20 -15 -11 -15 -10.6 -10 C-11 -6.4 -19.6 -6.4 -20 -10 Z M-8.6 -9.4 C-8.6 -14.4 .4 -14.4 .8 -9.4 C.4 -5.8 -8.2 -5.8 -8.6 -9.4 Z" fill="#ffffff" strokeWidth="1.8"/>
      <path d="M-30 -29 C-31 -36 -30.6 -43 -28 -48.6 C-24.4 -48 -21 -45.4 -18.8 -42.8 C-14 -44.2 -10 -44.2 -5.4 -42.8 C-3 -45.4 .2 -48 3.8 -48.6 C6.2 -43 6.8 -36 5.8 -29 C4 -16.6 -28.2 -16.6 -30 -29 Z" fill="#ffffff"/>
      <path d="M-8 -43.4 L-5.4 -42.8 C-3 -45.4 .2 -48 3.8 -48.6 C5.6 -44.6 6.4 -40 6.2 -35.4 C-1 -34.6 -7 -38 -8 -43.4 Z" fill="#f2b872" stroke="none"/><path d="M-26.6 -45 C-24.6 -44.4 -22.6 -42.6 -21.4 -41 L-26.8 -38.4 Z M2.4 -45 C.4 -44.4 -1.6 -42.6 -2.8 -41 L2.6 -38.4 Z" fill="#f9b8c6" stroke="none"/>
      <path d="M-22.6 -31.6 c1.8 2.4 4.8 2.4 6.6 0 M-8.4 -31.6 c1.8 2.4 4.8 2.4 6.6 0" strokeWidth="1.9"/><path d="M-13.8 -28.8 h3.2 l-1.6 1.8 Z" fill="#f08a9c" strokeWidth="1"/><path d="M-15 -25.6 c1 1.2 2.4 1.2 2.8 0 c.4 1.2 1.8 1.2 2.8 0" strokeWidth="1.4"/><ellipse cx="-22.4" cy="-27" rx="3" ry="1.8" fill="#f79aa6" opacity="0.6" stroke="none"/><ellipse cx="-2" cy="-27" rx="3" ry="1.8" fill="#f79aa6" opacity="0.6" stroke="none"/>
      <path d="M12 -50 h6.4 l-6.4 7 h6.4" strokeWidth="2"/><path d="M23 -61 h4.8 l-4.8 5.2 h4.8" strokeWidth="1.7"/>
    </g>
  ),
  guitar: (
    <g transform="translate(300 300)">
      <g transform="rotate(8)">
        <path d="M0 -55 C-14 -55 -18 -44 -13 -35 C-26 -28 -28 -7 -17 -1 C-8 3 8 3 17 -1 C28 -7 26 -28 13 -35 C18 -44 14 -55 0 -55 Z" fill="#b9693c" />
        <path d="M0 -51 C-10 -51 -13.6 -43 -9 -34 C-21 -27 -23 -9 -14 -4.4 C-6 -1 6 -1 14 -4.4 C23 -9 21 -27 9 -34 C13.6 -43 10 -51 0 -51 Z" fill="#f0b35f" strokeWidth={1.6} />
        <path d="M-15.6 -10 C-17 -16 -14.6 -23 -10 -26.6 M-8.6 -40 C-9.4 -44 -7 -47 -4 -47.6" stroke="#ffe3ac" strokeWidth={2.6} />
        <Rod d="M0 -30 L0 -98" color="#8a5a3c" width={6} />
        <path d="M-2.6 -90 h5.2 M-2.6 -81 h5.2 M-2.6 -72 h5.2 M-2.6 -63 h5.2 M-2.6 -54 h5.2" stroke="#f2c14e" strokeWidth={1.3} />
        <path d="M-6 -97 L-8 -112 C-3 -115 3 -115 8 -112 L6 -97 Z" fill="#b9693c" strokeWidth={2.2} />
        {[-101, -108].map(y => (
          <g key={y}>
            <circle cx="-10.5" cy={y} r="2.2" fill="#fff6ec" strokeWidth={1.5} />
            <circle cx="10.5" cy={y} r="2.2" fill="#fff6ec" strokeWidth={1.5} />
          </g>
        ))}
        <circle cx="0" cy="-26" r="7.6" fill="#fff0d0" strokeWidth={1.6} />
        <circle cx="0" cy="-26" r="5.4" fill="#5b3a2a" strokeWidth={1.4} />
        <Rod d="M-7 -9 h14" color="#8a5a3c" width={2.6} />
        <path d="M-1.8 -96 V-9 M1.8 -96 V-9" stroke="#fff6ec" strokeWidth={0.9} />
        <path d={HEART} transform="translate(12 -14) rotate(12) scale(0.34)" fill="#e8695a" strokeWidth={4} />
      </g>
    </g>
  ),
  balloons: (
    <g transform="translate(300 300)">
      <path d="M0 -9 C-3 -35 -12 -55 -15 -75 M0 -9 C1 -35 2 -60 2 -85 M0 -9 C4 -32 14 -50 18 -70" strokeWidth="1.8"/><ellipse cx="-18" cy="-92" rx="13.5" ry="16.5" transform="rotate(-10 -18 -92)" fill="#f7b2c4"/><path d="M-15 -76 l-2.6 4 h5 Z" fill="#f7b2c4" strokeWidth="1.8"/><ellipse cx="21" cy="-86" rx="13" ry="16" transform="rotate(12 21 -86)" fill="#f6cf5f"/><path d="M18 -70.5 l-2.4 4 h5 Z" fill="#f6cf5f" strokeWidth="1.8"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(2 -100) scale(1.5)" fill="#e8695a" strokeWidth="2.00"/><path d="M-25 -96 c1 -4 3 -6 6 -7 M14 -90 c1 -4 3 -6 6 -7 M-9 -112 c1 -3 3 -4 5 -4" stroke="#ffffff" strokeWidth="2.4"/><path d="M-8 0 C-8.6 -4 -8.6 -7 -8 -10 L8 -10 C8.6 -7 8.6 -4 8 0 Z" fill="#b9a4e6" strokeWidth="2.4"/><path d="M0 -10 V0" stroke="#fff6ec" strokeWidth="2.2"/>
    </g>
  ),
};
