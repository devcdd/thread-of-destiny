import type { ReactNode } from "react";

/**
 * 자리가 정해진 가구 그림. 방 그림(360 x 330) 좌표로 자리 기준점에 옮겨 둔다.
 * 바닥 가구는 밑변 가운데, 벽 가구는 가운데가 기준점이라 같은 자리 가구끼리 바꿔 놓아도 위치가 맞는다
 */
export const ZONE_FURNITURE_ART: Record<string, ReactNode> = {
  clock: (
    <g transform="translate(202 90)">
      <circle cx="0" cy="0" r="25" fill="#f7b2c4"/><circle cx="0" cy="0" r="18.5" fill="#fff6ec" strokeWidth="2.4"/><path d="M0 -14.5 v2.5 M0 14.5 v-2.5 M-14.5 0 h2.5 M14.5 0 h-2.5" strokeWidth="2"/><path data-part="hands" d="M0 0 L0 -10 M0 0 L7 4" strokeWidth="2.6"/><circle cx="0" cy="0" r="1.8" fill="#e8695a" strokeWidth="1.6"/>
    </g>
  ),
  mirror: (
    <g transform="translate(202 92)">
      <path d="M-13 -18 L0 -36 L13 -18" strokeWidth="2.2"/><circle cx="0" cy="-36" r="2" fill="#2d2b28"/><ellipse cx="0" cy="0" rx="23" ry="25" fill="#c9966b"/><ellipse cx="0" cy="0" rx="17.5" ry="19.5" fill="#dff0fb" strokeWidth="2.4"/><path d="M-9 -6 l7 -7 M-5 3 l12 -12" stroke="#ffffff" strokeWidth="2.6"/>
    </g>
  ),
  calendar: (
    <g transform="translate(202 90)">
      <path d="M-22 -24 C-8 -26 8 -26 22 -24 C24 -8 24 12 22 28 C8 30 -8 30 -22 28 C-24 12 -24 -8 -22 -24 Z" fill="#fff6ec"/><path d="M-22 -24 C-8 -26 8 -26 22 -24 L22.8 -10 C8 -11.5 -8 -11.5 -22.8 -10 Z" fill="#e8695a"/><path d="M-10 -30 v10 M10 -30 v10" strokeWidth="3.6"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(0 12) scale(0.95)" fill="#f7b2c4" strokeWidth="2.53"/>
    </g>
  ),
  photos: (
    <g transform="translate(202 90)">
      <path d="M-50 -22 C-28 -8 28 -8 50 -22" strokeWidth="2.2"/><g transform="translate(-31 -15.5) rotate(-7)"><path d="M-11 0 h22 v27 h-22 Z" fill="#ffffff"/><rect x="-8" y="3" width="16" height="15" fill="#f7b2c4" strokeWidth="1.8"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(0 11.5) scale(0.42)" fill="#e8695a" strokeWidth="2.86"/><path d="M0 -3 v6" stroke="#e8695a" strokeWidth="3.6"/></g><g transform="translate(0 -11.5) rotate(3)"><path d="M-11 0 h22 v27 h-22 Z" fill="#ffffff"/><rect x="-8" y="3" width="16" height="15" fill="#cfe6f7" strokeWidth="1.8"/><circle cx="3" cy="9" r="3.2" fill="#ffd36b" strokeWidth="1.4"/><path d="M-8 15 c3 -4 6 -4 9 0" strokeWidth="1.4"/><path d="M0 -3 v6" stroke="#f6cf5f" strokeWidth="3.6"/></g><g transform="translate(31 -15.5) rotate(8)"><path d="M-11 0 h22 v27 h-22 Z" fill="#ffffff"/><rect x="-8" y="3" width="16" height="15" fill="#e3f4ec" strokeWidth="1.8"/><circle cx="-3" cy="10" r="2.6" fill="#fff6ec" strokeWidth="1.3"/><circle cx="3.4" cy="10.6" r="2.6" fill="#fff6ec" strokeWidth="1.3"/><path d="M0 -3 v6" stroke="#8fb4e3" strokeWidth="3.6"/></g><circle cx="-50" cy="-22" r="2.2" fill="#e8695a" strokeWidth="1.6"/><circle cx="50" cy="-22" r="2.2" fill="#e8695a" strokeWidth="1.6"/>
    </g>
  ),
  garland: (
    <g transform="translate(0 0)">
      <path d="M2 6 C34 26 62 32 92 32 C124 32 152 24 180 14 C208 24 236 32 268 32 C298 32 326 26 358 6" strokeWidth="2.2"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(30 20.4) rotate(25)" fill="#f7b2c4" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(61 29.5) rotate(10)" fill="#f6cf5f" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(92 32) rotate(0)" fill="#9ccf9a" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(127 28.8) rotate(-8)" fill="#8fb4e3" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(155 22.3) rotate(-18)" fill="#b9a4e6" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(205 22.3) rotate(18)" fill="#f7b2c4" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(233 28.8) rotate(8)" fill="#f6cf5f" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(268 32) rotate(0)" fill="#9ccf9a" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(299 29.5) rotate(-10)" fill="#8fb4e3" strokeWidth="2.4"/><path d="M-9 0 L9 0 L0 20 Z" transform="translate(330 20.4) rotate(-25)" fill="#b9a4e6" strokeWidth="2.4"/><circle cx="2" cy="6" r="2.4" fill="#e8695a" strokeWidth="1.6"/><circle cx="180" cy="14" r="2.4" fill="#e8695a" strokeWidth="1.6"/><circle cx="358" cy="6" r="2.4" fill="#e8695a" strokeWidth="1.6"/>
    </g>
  ),
  lights: (
    <g transform="translate(0 0)">
      <circle cx="31.2" cy="31.5" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="61" cy="36" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="90.9" cy="33.1" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="149.6" cy="33.1" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="180" cy="36.5" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="210.7" cy="33.1" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="269.1" cy="33.1" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="299" cy="36" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><circle cx="328.8" cy="31.5" r="11.5" fill="#fff0a8" opacity="0.6" stroke="none"/><path d="M2 8 C40 30 82 30 120 12 C158 30 202 30 240 12 C278 30 320 30 358 8" strokeWidth="2.2"/><g transform="translate(31.2 20.5)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(61 25)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(90.9 22.1)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(149.6 22.1)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(180 25.5)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(210.7 22.1)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(269.1 22.1)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(299 25)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><g transform="translate(328.8 20.5)"><path d="M0 4 C-6 6 -7 14 0 17 C7 14 6 6 0 4 Z" fill="#ffd36b" strokeWidth="2"/><path d="M-2.6 0 h5.2 v4 h-5.2 Z" fill="#2d2b28" strokeWidth="1.4"/></g><circle cx="2" cy="8" r="2.2" fill="#fff6ec" strokeWidth="1.6"/><circle cx="120" cy="12" r="2.2" fill="#fff6ec" strokeWidth="1.6"/><circle cx="240" cy="12" r="2.2" fill="#fff6ec" strokeWidth="1.6"/><circle cx="358" cy="8" r="2.2" fill="#fff6ec" strokeWidth="1.6"/>
    </g>
  ),
  pendant: (
    <g transform="translate(204 0)">
      <path d="M0 -170 C1 -100 -1 -40 0 12" strokeWidth="2.2"/><path d="M-5 11 h10 l1.5 5 h-13 Z" fill="#736f68" strokeWidth="2"/><path d="M-7 16 C-17 19 -23 27 -24 36 C-8 39 8 39 24 36 C23 27 17 19 7 16 Z" fill="#f6cf5f"/><path d="M-7 37.5 c1 7 13 7 14 0" fill="#fff6c8" strokeWidth="2.2"/><path d="M-13 45 l-3 5 M0 48 v4 M13 45 l3 5" stroke="#f6cf5f" strokeWidth="2.2"/>
    </g>
  ),
  hanging: (
    <g transform="translate(340 0)">
      <path d="M0 -170 L0 10" strokeWidth="2"/><path d="M0 10 L-13 34 M0 10 L13 34" strokeWidth="2"/><path d="M-15 35 C-23 26 -13 15 -5 23 C-4 11 9 11 9 23 C17 16 24 27 15 35 Z" fill="#9ccf9a"/><path d="M-15 35 C-5 33 5 33 15 35 C15 45 11 52 7 54 C2 55.5 -2 55.5 -7 54 C-11 52 -15 45 -15 35 Z" fill="#fff6ec"/><path d="M-13.6 42 C-5 44 5 44 13.6 42" stroke="#e8695a" strokeWidth="2.2"/><path d="M11 37 C21 44 23 58 19 74 M-11 37 C-20 42 -22 52 -19 63" stroke="#5f9a5c" strokeWidth="2.2"/><ellipse cx="19" cy="48" rx="4.8" ry="3.1" transform="rotate(40 19 48)" fill="#9ccf9a" strokeWidth="1.8"/><ellipse cx="22.5" cy="60" rx="4.8" ry="3.1" transform="rotate(-10 22.5 60)" fill="#9ccf9a" strokeWidth="1.8"/><ellipse cx="18" cy="75" rx="4.8" ry="3.1" transform="rotate(-40 18 75)" fill="#9ccf9a" strokeWidth="1.8"/><ellipse cx="-19.5" cy="46" rx="4.8" ry="3.1" transform="rotate(-40 -19.5 46)" fill="#9ccf9a" strokeWidth="1.8"/><ellipse cx="-21.5" cy="55" rx="4.8" ry="3.1" transform="rotate(10 -21.5 55)" fill="#9ccf9a" strokeWidth="1.8"/><ellipse cx="-18" cy="64" rx="4.8" ry="3.1" transform="rotate(40 -18 64)" fill="#9ccf9a" strokeWidth="1.8"/>
    </g>
  ),
  beanbag: (
    <g transform="translate(56 300)">
      <path d="M-42 -3 C-48 -22 -36 -42 -16 -50 C-6 -58 16 -56 26 -44 C42 -36 48 -18 42 -3 C30 3 -30 3 -42 -3 Z" fill="#b9a4e6"/><path d="M-24 -28 C-10 -17 14 -17 28 -30" strokeWidth="2.4"/><path d="M-32 -10 c5 3 9 4 14 4 M24 -8 c4 -1 7 -3 9 -6" strokeWidth="2"/><path d="M-6 -53 c3 -3 8 -3 11 0" strokeWidth="2"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(-2 -38) scale(0.6)" fill="#f7b2c4" strokeWidth="3.33"/>
    </g>
  ),
  turntable: (
    <g transform="translate(56 300)">
      <path d="M-28 0 l3 -12 M28 0 l-3 -12" strokeWidth="3.6"/><path d="M-36 -12 C-37 -24 -37 -36 -35 -46 L35 -46 C37 -36 37 -24 36 -12 Z" fill="#c9966b"/><path d="M-28 -15 v-24" stroke="#e8695a" strokeWidth="4"/><path d="M-22 -15 v-27" stroke="#f6cf5f" strokeWidth="4"/><path d="M-16 -15 v-23" stroke="#8fb4e3" strokeWidth="4"/><path d="M-10 -15 v-26" stroke="#9ccf9a" strokeWidth="4"/><path d="M-3 -46 V-12" strokeWidth="2.4"/><circle cx="17" cy="-29" r="10" fill="#fff6ec" strokeWidth="2.2"/><circle cx="17" cy="-29" r="3.6" fill="#2d2b28" stroke="none"/><path d="M-27 -58 C-28 -68 -28 -76 -26 -84 L26 -84 C28 -76 28 -68 27 -58 Z" fill="#f7b2c4"/><path d="M-30 -46 L-28 -58 L28 -58 L30 -46 Z" fill="#fff6ec"/><ellipse cx="-6" cy="-58.5" rx="17" ry="4.6" fill="#2d2b28" strokeWidth="2"/><ellipse cx="-6" cy="-58.5" rx="5" ry="1.5" fill="#e8695a" stroke="none"/><path d="M21 -63 L9 -58" strokeWidth="2.4"/><circle cx="21.5" cy="-63" r="2.6" fill="#f6cf5f" strokeWidth="1.6"/><path d="M38 -80 v-13 l9 -3 v13" strokeWidth="2"/><ellipse cx="35.4" cy="-80" rx="3" ry="2.3" fill="#2d2b28" stroke="none"/><ellipse cx="44.4" cy="-83" rx="3" ry="2.3" fill="#2d2b28" stroke="none"/><path d="M-37 -90 v-11 l5 2" strokeWidth="2"/><ellipse cx="-39.6" cy="-90" rx="3" ry="2.3" fill="#2d2b28" stroke="none"/>
    </g>
  ),
  fishbowl: (
    <g transform="translate(56 300)">
      <path d="M-20 0 L-15 -32 M20 0 L15 -32 M-17.5 -14 H17.5" strokeWidth="3.4"/><path d="M-24 -31 C-10 -29 10 -29 24 -31 L23 -37 C10 -39 -10 -39 -23 -37 Z" fill="#c9966b"/><path d="M-12 -82 C-30 -78 -34 -54 -24 -44 C-14 -38 14 -38 24 -44 C34 -54 30 -78 12 -82 Z" fill="#eef7fd"/><path d="M-28.5 -66 C-18 -70 -8 -62 2 -66 C12 -70 21 -63 28.5 -66 C30 -57 29 -50 24 -44 C14 -38 -14 -38 -24 -44 C-29 -50 -30 -57 -28.5 -66 Z" fill="#a9d4f2" strokeWidth="2"/><path d="M15 -42 c0 -6 3 -9 2 -15 M19 -42 c1 -4 4 -6 5 -10" stroke="#5f9a5c" strokeWidth="2.4"/><g data-part="fish"><path d="M-12 -54 c6 -6 15 -4 17 0 c-2 4 -11 6 -17 0 Z M-12 -54 l-6 -4.5 v9 Z" fill="#e8695a" strokeWidth="1.8"/><circle cx="1" cy="-55" r="0.9" fill="#2d2b28" stroke="none"/></g><circle cx="9" cy="-61" r="1.6" fill="#ffffff" strokeWidth="1.2"/><circle cx="12" cy="-70" r="2" fill="#ffffff" strokeWidth="1.2"/><ellipse cx="0" cy="-82" rx="13" ry="3.2" fill="#eef7fd" strokeWidth="2.6"/>
    </g>
  ),
  easel: (
    <g transform="translate(56 300)">
      <path d="M-24 0 L-7 -98 M24 0 L7 -98 M0 -12 L0 -98" strokeWidth="7.800000000000001"/><path d="M-24 0 L-7 -98 M24 0 L7 -98 M0 -12 L0 -98" stroke="#c9966b" strokeWidth="3.6"/><path d="M-26 -92 C-10 -94 10 -94 26 -92 C27 -72 27 -54 26 -36 C10 -34 -10 -34 -26 -36 C-27 -54 -27 -72 -26 -92 Z" fill="#eaf4fb"/><circle cx="12" cy="-76" r="6" fill="#ffd36b" strokeWidth="2"/><path d="M-26.4 -52 C-17 -65 -7 -65 2 -54 C8 -62 17 -62 26.4 -52 L26 -36 C10 -34 -10 -34 -26 -36 Z" fill="#9ccf9a" strokeWidth="2"/><path d="M-31 -32 H31" strokeWidth="8.2"/><path d="M-31 -32 H31" stroke="#c9966b" strokeWidth="4"/><path d="M-9 -99 H9" strokeWidth="7.2"/><path d="M-9 -99 H9" stroke="#c9966b" strokeWidth="3"/><ellipse cx="33" cy="-5" rx="12" ry="6" fill="#e8b97a" strokeWidth="2.4"/><circle cx="27" cy="-6" r="2" fill="#e8695a" stroke="none"/><circle cx="33" cy="-7.4" r="2" fill="#8fb4e3" stroke="none"/><circle cx="39" cy="-5.4" r="2" fill="#f6cf5f" stroke="none"/>
    </g>
  ),
  tree: (
    <g transform="translate(56 300)">
      <path d="M-13 0 C-14.5 -5 -14.5 -9 -12 -13 L12 -13 C14.5 -9 14.5 -5 13 0 Z" fill="#e8695a"/><path d="M0 -62 C-10 -44 -26 -28 -38 -17 C-20 -10 20 -10 38 -17 C26 -28 10 -44 0 -62 Z" fill="#8cc68f"/><path d="M0 -90 C-8 -72 -20 -58 -30 -47 C-14 -41 14 -41 30 -47 C20 -58 8 -72 0 -90 Z" fill="#8cc68f"/><path d="M0 -114 C-6 -100 -14 -87 -21 -77 C-10 -72 10 -72 21 -77 C14 -87 6 -100 0 -114 Z" fill="#8cc68f"/><path d="M-24 -30 C-8 -22 8 -22 24 -30 M-17 -58 C-6 -52 6 -52 17 -58 M-10 -86 C-3 -82 3 -82 10 -86" stroke="#fff6ec" strokeWidth="2.4"/><circle cx="-14" cy="-22" r="3.6" fill="#e8695a" strokeWidth="1.8"/><circle cx="4" cy="-19" r="3.6" fill="#f6cf5f" strokeWidth="1.8"/><circle cx="20" cy="-24" r="3.6" fill="#f7b2c4" strokeWidth="1.8"/><circle cx="-8" cy="-50" r="3.6" fill="#8fb4e3" strokeWidth="1.8"/><circle cx="10" cy="-51" r="3.6" fill="#e8695a" strokeWidth="1.8"/><circle cx="0" cy="-80" r="3.6" fill="#f6cf5f" strokeWidth="1.8"/><path d="M0 -130 l3.2 7 7.4 .8 -5.6 5 1.6 7.4 -6.6 -3.8 -6.6 3.8 1.6 -7.4 -5.6 -5 7.4 -.8 Z" fill="#f6cf5f" strokeWidth="2.2"/><path d="M-34 0 v-12 h14 v12 Z" fill="#f6cf5f" strokeWidth="2.4"/><path d="M-27 0 v-12 M-27 -12 c-5 -6 -8 -1 0 0 c8 -1 5 -6 0 0" stroke="#e8695a" strokeWidth="2"/><path d="M19 0 v-16 h16 v16 Z" fill="#f7b2c4" strokeWidth="2.4"/><path d="M27 0 v-16 M27 -16 c-5 -6 -8 -1 0 0 c8 -1 5 -6 0 0" stroke="#8fb4e3" strokeWidth="2"/>
    </g>
  ),
  moon: (
    <g transform="translate(56 300)">
      <circle cx="0" cy="-63" r="27" fill="#fff3b8" opacity="0.6" stroke="none"/><path d="M-13 -31 L-16 0 M13 -31 L16 0 M0 -30 V-5" strokeWidth="3"/><path d="M-22 -34 C-8 -38 8 -38 22 -34 C8 -30 -8 -30 -22 -34 Z" fill="#fff6ec"/><path d="M-7 -36 h14 l-2 -5 h-10 Z" fill="#c9966b" strokeWidth="2.2"/><path d="M100 84 c-9 2-14 10-12 19 2 8 10 13 19 11-6 5-17 4-23-3-6-8-4-20 4-26 4-2 8-3 12-1Z" transform="translate(0 -63) scale(1.25) translate(-93.5 -100)" fill="#f6e7a8" strokeWidth="2"/><path d="M0 -5 L1.4 -1.4 L5 0 L1.4 1.4 L0 5 L-1.4 1.4 L-5 0 L-1.4 -1.4 Z" transform="translate(-23 -82) scale(0.9)" fill="#f6cf5f" strokeWidth="1.67"/><path d="M0 -5 L1.4 -1.4 L5 0 L1.4 1.4 L0 5 L-1.4 1.4 L-5 0 L-1.4 -1.4 Z" transform="translate(24 -52) scale(0.7)" fill="#f6cf5f" strokeWidth="2.14"/><path d="M0 -5 L1.4 -1.4 L5 0 L1.4 1.4 L0 5 L-1.4 1.4 L-5 0 L-1.4 -1.4 Z" transform="translate(19 -86) scale(0.6)" fill="#fff6ec" strokeWidth="2.50"/>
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
      <ellipse cx="-41" cy="-4" rx="12" ry="4.6" fill="#f7b2c4" strokeWidth="2.4"/><ellipse cx="41" cy="-4" rx="12" ry="4.6" fill="#8fb4e3" strokeWidth="2.4"/><path d="M-25 -22 L-28 0 M25 -22 L28 0 M0 -20 V-3" strokeWidth="3.4"/><path d="M-38 -30 C-20 -23 20 -23 38 -30 L38 -25.5 C20 -18.5 -20 -18.5 -38 -25.5 Z" fill="#c9966b"/><path d="M-38 -30 C-20 -37 20 -37 38 -30 C20 -23 -20 -23 -38 -30 Z" fill="#fff6ec"/><path d="M-7 -33 C-10 -40 -7 -47 0 -47 C7 -47 10 -40 7 -33 Z" fill="#ffffff" strokeWidth="2.2"/><circle cx="0" cy="-49" r="1.7" fill="#e8695a" strokeWidth="1.4"/><path d="M7.6 -41 c4 -1 5 -4 7 -6 M-7.6 -44 c-5 0 -5 8 0 8" strokeWidth="2"/><path d="M-30 -42 h12 c0 6 -2 10 -6 10 c-4 0 -6 -4 -6 -10 Z" fill="#f7b2c4" strokeWidth="2.2"/><path d="M-30 -40 c-4 0 -4 5 1 5" strokeWidth="1.8"/><path d="M18 -42 h12 c0 6 -2 10 -6 10 c-4 0 -6 -4 -6 -10 Z" fill="#8fb4e3" strokeWidth="2.2"/><path d="M30 -40 c4 0 4 5 -1 5" strokeWidth="1.8"/><path data-part="steam" d="M-24 -46 c-2 -3 2 -5 0 -8 M24 -46 c-2 -3 2 -5 0 -8" strokeWidth="1.6"/>
    </g>
  ),
  teddy: (
    <g transform="translate(300 300)">
      <circle cx="-15" cy="-58" r="7.4" fill="#d9a877"/><circle cx="15" cy="-58" r="7.4" fill="#d9a877"/><circle cx="-15" cy="-58" r="3" fill="#f3d3b0" stroke="none"/><circle cx="15" cy="-58" r="3" fill="#f3d3b0" stroke="none"/><path d="M-18 -5 C-24 -17 -20 -32 -8 -36 L8 -36 C20 -32 24 -17 18 -5 C8 -1 -8 -1 -18 -5 Z" fill="#d9a877"/><ellipse cx="0" cy="-17" rx="9" ry="10" fill="#f3d3b0" strokeWidth="2"/><ellipse cx="-21" cy="-22" rx="6" ry="10" transform="rotate(25 -21 -22)" fill="#d9a877"/><ellipse cx="21" cy="-22" rx="6" ry="10" transform="rotate(-25 21 -22)" fill="#d9a877"/><ellipse cx="-16" cy="-6" rx="9.5" ry="7.4" fill="#d9a877"/><ellipse cx="16" cy="-6" rx="9.5" ry="7.4" fill="#d9a877"/><circle cx="-17" cy="-6" r="3.4" fill="#f3d3b0" stroke="none"/><circle cx="17" cy="-6" r="3.4" fill="#f3d3b0" stroke="none"/><ellipse cx="0" cy="-46" rx="19.5" ry="16.5" fill="#d9a877"/><ellipse cx="0" cy="-41" rx="8" ry="6" fill="#f3d3b0" strokeWidth="2"/><path d="M-2.6 -44 h5.2 l-2.6 3 Z" fill="#2d2b28" strokeWidth="1.4"/><path d="M0 -41 v2.2 M-3 -37.8 c1.5 1.5 4.5 1.5 6 0" strokeWidth="1.6"/><circle cx="-8.5" cy="-48.5" r="1.9" fill="#2d2b28" stroke="none"/><circle cx="8.5" cy="-48.5" r="1.9" fill="#2d2b28" stroke="none"/><path d="M0 -31 l-9 -5 v10 Z M0 -31 l9 -5 v10 Z" fill="#e8695a" strokeWidth="2"/><circle cx="0" cy="-31" r="2.6" fill="#e8695a" strokeWidth="1.8"/>
    </g>
  ),
  cat: (
    <g transform="translate(300 300)">
      <path d="M-36 -8 C-38 -18 -22 -21 0 -21 C22 -21 38 -18 36 -8 C34 1 -34 1 -36 -8 Z" fill="#8fb4e3"/><g data-part="tail"><path d="M22 -14 C36 -12 38 -24 31 -29" strokeWidth="7.800000000000001"/><path d="M22 -14 C36 -12 38 -24 31 -29" stroke="#ffffff" strokeWidth="3.6"/></g><path d="M-20 -13 C-24 -28 -8 -37 8 -35 C22 -33 30 -23 25 -13 C12 -9 -8 -9 -20 -13 Z" fill="#ffffff"/><path d="M4 -35 C14 -35 22 -30 25 -22 C17 -22 8 -27 4 -35 Z" fill="#f2b872" strokeWidth="1.8"/><path d="M-27 -27 C-28 -34 -28 -41 -26 -47 L-18 -41 C-14 -43 -10 -43 -6 -41 L2 -47 C4 -41 4 -34 3 -27 C1 -18 -25 -18 -27 -27 Z" fill="#ffffff"/><path d="M-6 -41 L2 -47 C3.6 -42 4 -38 3.6 -34 C0 -35 -4 -38 -6 -41 Z" fill="#f2b872" strokeWidth="1.8"/><path d="M-21 -31 c1.6 1.6 3.6 1.6 5 0 M-9 -31 c1.6 1.6 3.6 1.6 5 0" strokeWidth="1.8"/><path d="M-13.4 -28.6 h2.8 l-1.4 1.8 Z" fill="#f7b2c4" strokeWidth="1.2"/><path d="M10 -50 h6 l-6 7 h6" strokeWidth="1.8"/><path d="M21 -60 h4.4 l-4.4 5 h4.4" strokeWidth="1.5"/>
    </g>
  ),
  guitar: (
    <g transform="translate(300 300)">
      <g transform="rotate(8)"><path d="M0 -52 C-12 -52 -15 -42 -11 -34 C-22 -28 -24 -8 -14 -2 C-6 2 6 2 14 -2 C24 -8 22 -28 11 -34 C15 -42 12 -52 0 -52 Z" fill="#e8b97a"/><path d="M0 -30 L0 -96" strokeWidth="8.8"/><path d="M0 -30 L0 -96" stroke="#b98a62" strokeWidth="4.6"/><path d="M-5.4 -96 h10.8 l1 -13 h-12.8 Z" fill="#b98a62" strokeWidth="2.4"/><path d="M-6.4 -100 h-3 M-6.8 -105 h-3 M6.4 -100 h3 M6.8 -105 h3" strokeWidth="2"/><circle cx="0" cy="-27" r="5.6" fill="#2d2b28" stroke="none"/><path d="M-6.5 -10 h13" strokeWidth="3.2"/><path d="M-1.4 -94 V-10 M1.4 -94 V-10" stroke="#fff6ec" strokeWidth="0.9"/></g>
    </g>
  ),
  balloons: (
    <g transform="translate(300 300)">
      <path d="M0 -9 C-3 -35 -12 -55 -15 -75 M0 -9 C1 -35 2 -60 2 -85 M0 -9 C4 -32 14 -50 18 -70" strokeWidth="1.8"/><ellipse cx="-18" cy="-92" rx="13.5" ry="16.5" transform="rotate(-10 -18 -92)" fill="#f7b2c4"/><path d="M-15 -76 l-2.6 4 h5 Z" fill="#f7b2c4" strokeWidth="1.8"/><ellipse cx="21" cy="-86" rx="13" ry="16" transform="rotate(12 21 -86)" fill="#f6cf5f"/><path d="M18 -70.5 l-2.4 4 h5 Z" fill="#f6cf5f" strokeWidth="1.8"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(2 -100) scale(1.5)" fill="#e8695a" strokeWidth="2.00"/><path d="M-25 -96 c1 -4 3 -6 6 -7 M14 -90 c1 -4 3 -6 6 -7 M-9 -112 c1 -3 3 -4 5 -4" stroke="#ffffff" strokeWidth="2.4"/><path d="M-8 0 C-8.6 -4 -8.6 -7 -8 -10 L8 -10 C8.6 -7 8.6 -4 8 0 Z" fill="#b9a4e6" strokeWidth="2.4"/><path d="M0 -10 V0" stroke="#fff6ec" strokeWidth="2.2"/>
    </g>
  ),
};
