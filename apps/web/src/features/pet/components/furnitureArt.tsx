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
      <path d="M-28 0 l3 -12 M28 0 l-3 -12" strokeWidth="3.6"/><path d="M-36 -12 C-37 -24 -37 -36 -35 -46 L35 -46 C37 -36 37 -24 36 -12 Z" fill="#c9966b"/><path d="M-28 -15 v-24" stroke="#e8695a" strokeWidth="4"/><path d="M-22 -15 v-27" stroke="#f6cf5f" strokeWidth="4"/><path d="M-16 -15 v-23" stroke="#8fb4e3" strokeWidth="4"/><path d="M-10 -15 v-26" stroke="#9ccf9a" strokeWidth="4"/><path d="M-3 -46 V-12" strokeWidth="2.4"/><circle cx="17" cy="-29" r="10" fill="#fff6ec" strokeWidth="2.2"/><circle cx="17" cy="-29" r="3.6" fill="#2d2b28" stroke="none"/><path d="M-27 -58 C-28 -68 -28 -76 -26 -84 L26 -84 C28 -76 28 -68 27 -58 Z" fill="#f7b2c4"/><path d="M-30 -46 L-28 -58 L28 -58 L30 -46 Z" fill="#fff6ec"/><ellipse cx="-6" cy="-58.5" rx="17" ry="4.6" fill="#2d2b28" strokeWidth="2"/><ellipse cx="-6" cy="-58.5" rx="5" ry="1.5" fill="#e8695a" stroke="none"/><path d="M21 -63 L9 -58" strokeWidth="2.4"/><circle cx="21.5" cy="-63" r="2.6" fill="#f6cf5f" strokeWidth="1.6"/><path d="M38 -80 v-13 l9 -3 v13" strokeWidth="2"/><ellipse cx="35.4" cy="-80" rx="3" ry="2.3" fill="#2d2b28" stroke="none"/><ellipse cx="44.4" cy="-83" rx="3" ry="2.3" fill="#2d2b28" stroke="none"/><path d="M-37 -90 v-11 l5 2" strokeWidth="2"/><ellipse cx="-39.6" cy="-90" rx="3" ry="2.3" fill="#2d2b28" stroke="none"/>
    </g>
  ),
  fishbowl: (
    <g transform="translate(56 300)">
      <path d="M-20 0 L-15 -32 M20 0 L15 -32 M-17.5 -14 H17.5" strokeWidth="3.4"/><path d="M-24 -31 C-10 -29 10 -29 24 -31 L23 -37 C10 -39 -10 -39 -23 -37 Z" fill="#c9966b"/><path d="M-12 -82 C-30 -78 -34 -54 -24 -44 C-14 -38 14 -38 24 -44 C34 -54 30 -78 12 -82 Z" fill="#eef7fd"/><path d="M-28.5 -66 C-18 -70 -8 -62 2 -66 C12 -70 21 -63 28.5 -66 C30 -57 29 -50 24 -44 C14 -38 -14 -38 -24 -44 C-29 -50 -30 -57 -28.5 -66 Z" fill="#a9d4f2" strokeWidth="2"/><path d="M15 -42 c0 -6 3 -9 2 -15 M19 -42 c1 -4 4 -6 5 -10" stroke="#5f9a5c" strokeWidth="2.4"/><g data-part="fish"><path d="M-11 -54 C-14 -59 -19 -60.4 -20 -59 C-19 -56 -18.6 -55 -18 -54 C-18.6 -53 -19 -52 -20 -49 C-19 -47.6 -14 -49 -11 -54 Z M-6 -58.4 C-4 -62 1 -61 1 -58 Z" fill="#f28b62" strokeWidth="1.5"/><path d="M-13 -54 C-8 -60.6 3 -60 6 -54 C3 -48 -8 -47.4 -13 -54 Z" fill="#f28b62" strokeWidth="1.7"/><path d="M-9 -52 C-4 -48.8 1 -49.4 4 -52.4" stroke="#ffd9b8" strokeWidth="1.8"/><circle cx="1.6" cy="-55.2" r="1.5" fill="#2d2b28" stroke="none"/><circle cx="1.1" cy="-55.8" r="0.6" fill="#ffffff" stroke="none"/></g><circle cx="9" cy="-61" r="1.6" fill="#ffffff" strokeWidth="1.2"/><circle cx="12" cy="-70" r="2" fill="#ffffff" strokeWidth="1.2"/><ellipse cx="0" cy="-82" rx="13" ry="3.2" fill="#eef7fd" strokeWidth="2.6"/>
    </g>
  ),
  easel: (
    <g transform="translate(56 300)">
      <path d="M-24 0 L-7 -98 M24 0 L7 -98 M0 -12 L0 -98" strokeWidth="7.800000000000001"/><path d="M-24 0 L-7 -98 M24 0 L7 -98 M0 -12 L0 -98" stroke="#c9966b" strokeWidth="3.6"/><path d="M-26 -92 C-10 -94 10 -94 26 -92 C27 -72 27 -54 26 -36 C10 -34 -10 -34 -26 -36 C-27 -54 -27 -72 -26 -92 Z" fill="#eaf4fb"/><circle cx="12" cy="-76" r="6" fill="#ffd36b" strokeWidth="2"/><path d="M-26.4 -52 C-17 -65 -7 -65 2 -54 C8 -62 17 -62 26.4 -52 L26 -36 C10 -34 -10 -34 -26 -36 Z" fill="#9ccf9a" strokeWidth="2"/><path d="M-31 -32 H31" strokeWidth="8.2"/><path d="M-31 -32 H31" stroke="#c9966b" strokeWidth="4"/><path d="M-9 -99 H9" strokeWidth="7.2"/><path d="M-9 -99 H9" stroke="#c9966b" strokeWidth="3"/><ellipse cx="33" cy="-5" rx="12" ry="6" fill="#e8b97a" strokeWidth="2.4"/><circle cx="27" cy="-6" r="2" fill="#e8695a" stroke="none"/><circle cx="33" cy="-7.4" r="2" fill="#8fb4e3" stroke="none"/><circle cx="39" cy="-5.4" r="2" fill="#f6cf5f" stroke="none"/>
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
      <g transform="rotate(8)"><path d="M0 -52 C-12 -52 -15 -42 -11 -34 C-22 -28 -24 -8 -14 -2 C-6 2 6 2 14 -2 C24 -8 22 -28 11 -34 C15 -42 12 -52 0 -52 Z" fill="#e8b97a"/><path d="M0 -30 L0 -96" strokeWidth="8.8"/><path d="M0 -30 L0 -96" stroke="#b98a62" strokeWidth="4.6"/><path d="M-5.4 -96 h10.8 l1 -13 h-12.8 Z" fill="#b98a62" strokeWidth="2.4"/><path d="M-6.4 -100 h-3 M-6.8 -105 h-3 M6.4 -100 h3 M6.8 -105 h3" strokeWidth="2"/><circle cx="0" cy="-27" r="5.6" fill="#2d2b28" stroke="none"/><path d="M-6.5 -10 h13" strokeWidth="3.2"/><path d="M-1.4 -94 V-10 M1.4 -94 V-10" stroke="#fff6ec" strokeWidth="0.9"/></g>
    </g>
  ),
  balloons: (
    <g transform="translate(300 300)">
      <path d="M0 -9 C-3 -35 -12 -55 -15 -75 M0 -9 C1 -35 2 -60 2 -85 M0 -9 C4 -32 14 -50 18 -70" strokeWidth="1.8"/><ellipse cx="-18" cy="-92" rx="13.5" ry="16.5" transform="rotate(-10 -18 -92)" fill="#f7b2c4"/><path d="M-15 -76 l-2.6 4 h5 Z" fill="#f7b2c4" strokeWidth="1.8"/><ellipse cx="21" cy="-86" rx="13" ry="16" transform="rotate(12 21 -86)" fill="#f6cf5f"/><path d="M18 -70.5 l-2.4 4 h5 Z" fill="#f6cf5f" strokeWidth="1.8"/><path d="M0 10 c-8-5-13-9-13-15 0-4 3-7 6-7 3 0 5 2 7 5 2-3 4-5 7-5 3 0 6 3 6 7 0 6-5 10-13 15Z" transform="translate(2 -100) scale(1.5)" fill="#e8695a" strokeWidth="2.00"/><path d="M-25 -96 c1 -4 3 -6 6 -7 M14 -90 c1 -4 3 -6 6 -7 M-9 -112 c1 -3 3 -4 5 -4" stroke="#ffffff" strokeWidth="2.4"/><path d="M-8 0 C-8.6 -4 -8.6 -7 -8 -10 L8 -10 C8.6 -7 8.6 -4 8 0 Z" fill="#b9a4e6" strokeWidth="2.4"/><path d="M0 -10 V0" stroke="#fff6ec" strokeWidth="2.2"/>
    </g>
  ),
};
