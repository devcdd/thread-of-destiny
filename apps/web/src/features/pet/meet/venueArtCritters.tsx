/**
 * 만나기 바깥 장소에 사는 동물. 캐릭터와 한 그림으로 보이게 눈의 반짝임과 볼의 붉은 기를 똑같이 쓴다.
 * 바닥이나 물에 닿는 가운데가 (0, 0)이고, 따로 움직이는 부분은 data-part로 이름을 단다
 */

const INK = "#2d2b28";
const CREAM = "#fff6ec";
const SNOW = "#ffffff";
const BLUSH = "#f79aa6";
const PINK = "#f7b2c4";
const BEAK = "#f3a04a";

interface IFace {
  x?: number;
  y: number;
  /** 가운데에서 한쪽까지의 거리 */
  gap: number;
  r?: number;
}

/** 옆을 보는 동물의 눈 하나 */
export const Eye = ({ x, y, r = 2.8 }: { x: number; y: number; r?: number }) => (
  <g stroke="none">
    <ellipse cx={x} cy={y} rx={r} ry={r * 1.18} fill={INK} />
    <circle cx={x - r * 0.3} cy={y - r * 0.46} r={r * 0.4} fill={SNOW} />
    <circle cx={x + r * 0.34} cy={y + r * 0.46} r={r * 0.2} fill={SNOW} fillOpacity={0.7} />
  </g>
);

export const Eyes = ({ x = 0, y, gap, r }: IFace) => (
  <>
    <Eye x={x - gap} y={y} r={r} />
    <Eye x={x + gap} y={y} r={r} />
  </>
);

export const Blush = ({ x = 0, y, gap, r = 3 }: IFace) => (
  <g stroke="none" fill={BLUSH} fillOpacity={0.62}>
    <ellipse cx={x - gap} cy={y} rx={r} ry={r * 0.68} />
    <ellipse cx={x + gap} cy={y} rx={r} ry={r * 0.68} />
  </g>
);

const GINGER = "#f3b06c";
const GINGER_DARK = "#d98a45";

/** 앉아 있는 고양이. 꼬리(wag)는 살랑거린다 */
export const Cat = () => (
  <>
    <g data-part="wag">
      <path d="M13 -4 C31 0 43 -15 37 -33 C35 -40 26 -39 27 -32 C29 -21 24 -14 12 -14 Z" fill={GINGER} strokeWidth={2} />
      <path d="M36.6 -30 C36 -40 26 -40 27 -31 C30 -29.4 33.6 -29.2 36.6 -30 Z" fill={CREAM} strokeWidth={1.4} />
    </g>
    <path d="M-19 -2 C-25 -20 -14 -35 0 -35 C14 -35 25 -20 19 -2 C10 2 -10 2 -19 -2 Z" fill={GINGER} strokeWidth={2.2} />
    <path d="M-9 -28 C-13 -14 -8 -5 0 -5 C8 -5 13 -14 9 -28 Z" fill={CREAM} stroke="none" />
    <path d="M-20.5 -15 l6 1.6 M-20.5 -9 l5 0.6 M20.5 -15 l-6 1.6 M20.5 -9 l-5 0.6" stroke={GINGER_DARK} strokeWidth={2.4} />
    <path d="M-14 -1 C-15 -7 -3 -7 -3 -1 C-3 2 -14 2 -14 -1 Z M14 -1 C15 -7 3 -7 3 -1 C3 2 14 2 14 -1 Z" fill={CREAM} strokeWidth={1.8} />
    <path d="M-22 -46 C-23 -54 -22 -63 -20 -67 C-18 -69 -10 -64 -7 -61 C-3 -62.5 3 -62.5 7 -61 C10 -64 18 -69 20 -67 C22 -63 23 -54 22 -46 C22 -34 11 -28 0 -28 C-11 -28 -22 -34 -22 -46 Z" fill={GINGER} strokeWidth={2.2} />
    <path d="M-18.5 -62 L-17.5 -53 L-10.5 -58.5 Z M18.5 -62 L17.5 -53 L10.5 -58.5 Z" fill={PINK} stroke="none" />
    <path d="M0 -61 v6.5 M-5 -60 l0.8 4.5 M5 -60 l-0.8 4.5 M-21.5 -44 l4.5 0.4 M21.5 -44 l-4.5 0.4" stroke={GINGER_DARK} strokeWidth={2.2} />
    <path d="M-9.5 -37 C-9.5 -42 -4 -43 0 -41.5 C4 -43 9.5 -42 9.5 -37 C8.5 -31.5 -8.5 -31.5 -9.5 -37 Z" fill={CREAM} stroke="none" />
    <path d="M-2.2 -41 h4.4 l-2.2 2.6 Z" fill="#e88a94" stroke="none" />
    <path d="M-3.8 -36.2 C-2.8 -34.4 -0.6 -34.6 0 -37 C0.6 -34.6 2.8 -34.4 3.8 -36.2" strokeWidth={1.4} />
    <Eyes y={-46} gap={10} r={3.3} />
    <Blush y={-39.5} gap={15} />
  </>
);

/** 오리. 몸 가운데 물에 닿는 곳이 (0, 0)이고 오른쪽을 본다 */
export const Duck = ({ body = "#ffffff" }: { body?: string }) => (
  <>
    <path d="M4 -18 C-4 -12 -14 -16 -25 -19 C-27 -11 -24 1 -12 3 C-2 5 10 5 16 1 C24 -5 22 -14 18 -18 Z" fill={body} strokeWidth={2} />
    <path d="M-15 -10 C-8 -15 4 -14 7 -9 C5 -1 -8 0 -15 -10 Z" fill={body} strokeWidth={1.8} strokeOpacity={0.55} />
    <path d="M-9 -7 c4 2 8 2 11 0" strokeWidth={1.4} strokeOpacity={0.35} />
    <circle cx="12" cy="-22" r="10" fill={body} strokeWidth={2} />
    <path d="M20 -23 C25 -24 30 -22 30 -20 C29 -17 24 -16 19 -18 Z" fill={BEAK} strokeWidth={1.8} />
    <ellipse cx="10.5" cy="-17.8" rx="2.8" ry="1.9" fill={BLUSH} fillOpacity={0.7} stroke="none" />
    <Eye x={15} y={-24} r={2.2} />
  </>
);

const CORAL = "#ee7362";
const CORAL_DARK = "#cf5346";

/** 게. 다리(legs)는 걸을 때 까딱인다 */
export const Crab = () => (
  <>
    <g data-part="legs">
      <path d="M-15 -8 C-21 -9 -26 -6 -28 0 M-14 -4 C-18 -4 -21 -1 -22 3 M15 -8 C21 -9 26 -6 28 0 M14 -4 C18 -4 21 -1 22 3" stroke={CORAL_DARK} strokeWidth={3.4} />
    </g>
    <path d="M-15 -13 C-21 -14 -24 -17 -25 -20 M15 -13 C21 -14 24 -17 25 -20" stroke={CORAL_DARK} strokeWidth={4} />
    <path d="M-25 -18 C-35 -20 -36 -32 -28 -36 C-28.5 -31 -27 -28.5 -24.5 -28 C-22 -29 -20.5 -31.5 -20.5 -35 C-13 -31 -15 -19 -25 -18 Z" fill={CORAL} strokeWidth={2} />
    <path d="M25 -18 C35 -20 36 -32 28 -36 C28.5 -31 27 -28.5 24.5 -28 C22 -29 20.5 -31.5 20.5 -35 C13 -31 15 -19 25 -18 Z" fill={CORAL} strokeWidth={2} />
    <path d="M-6.5 -20 v-6 M6.5 -20 v-6" stroke={CORAL_DARK} strokeWidth={3.4} />
    <path d="M-20 -10 C-20 -21 -9 -23 0 -23 C9 -23 20 -21 20 -10 C18 -1 9 1.5 0 1.5 C-9 1.5 -18 -1 -20 -10 Z" fill={CORAL} strokeWidth={2.2} />
    <path d="M-11 -18.5 h0.01 M-5 -20 h0.01 M11 -18.5 h0.01" stroke="#f9a798" strokeWidth={3} />
    <circle cx="-6.5" cy="-28" r="4.8" fill={SNOW} strokeWidth={1.7} />
    <circle cx="6.5" cy="-28" r="4.8" fill={SNOW} strokeWidth={1.7} />
    <Eyes y={-27.5} gap={6} r={2.6} />
    <path d="M-4 -9.5 c2.4 2.6 5.6 2.6 8 0" strokeWidth={1.7} />
    <Blush y={-10} gap={11} r={2.8} />
  </>
);

/** 나비. 날개(flap)는 접었다 편다 */
export const Butterfly = ({ color }: { color: string }) => (
  <>
    <g data-part="flap">
      <path d="M-1 0 C-5 -15 -22 -19 -23 -8 C-23 0 -12 3 -1 1 Z M1 0 C5 -15 22 -19 23 -8 C23 0 12 3 1 1 Z" fill={color} strokeWidth={1.6} />
      <path d="M-1 1 C-13 1 -19 7 -15 13 C-10 18 -3 9 -1 3 Z M1 1 C13 1 19 7 15 13 C10 18 3 9 1 3 Z" fill={color} strokeWidth={1.6} />
      <path d="M-6 -4 C-9 -11.5 -18 -13.5 -18.5 -8 C-18 -3.5 -11 -2 -6 -4 Z M6 -4 C9 -11.5 18 -13.5 18.5 -8 C18 -3.5 11 -2 6 -4 Z" fill={SNOW} fillOpacity={0.5} stroke="none" />
      <path d="M-11 9 h0.01 M11 9 h0.01" stroke={SNOW} strokeOpacity={0.75} strokeWidth={3.4} />
    </g>
    <path d="M0 -6 C2.4 -5 2 9 0 11 C-2 9 -2.4 -5 0 -6 Z" fill="#6b4c3c" strokeWidth={1.2} />
    <path d="M-0.6 -6 C-2 -10 -4 -12 -6.6 -12.6 M0.6 -6 C2 -10 4 -12 6.6 -12.6" strokeWidth={1.2} />
  </>
);

const FLEECE = "#fff6ec";
const SHEEP_SKIN = "#f3d8c4";

export const Sheep = ({ isFlipped = false }: { isFlipped?: boolean }) => (
  <g transform={isFlipped ? "scale(-1 1)" : undefined}>
    <path d="M-20 -14 v11 M-7 -12 v10 M10 -12 v10 M22 -14 v11" stroke={SHEEP_SKIN} strokeWidth={8} />
    <path d="M-20 -3 v2 M-7 -2 v2 M10 -2 v2 M22 -3 v2" stroke="#7a5a4a" strokeWidth={8} />
    <circle cx="-41" cy="-36" r="7.5" fill={FLEECE} strokeWidth={2.2} />
    <path d="M-35 -28 C-48 -38 -40 -56 -26 -55 C-24 -69 -6 -74 3 -65 C14 -76 34 -70 34 -56 C47 -53 50 -36 39 -30 C42 -17 27 -8 16 -14 C8 -5 -9 -5 -15 -13 C-27 -7 -41 -15 -35 -28 Z" fill={FLEECE} strokeWidth={2.2} />
    <path d="M-22 -44 c-6 -1 -6 -10 1 -10 c5 0 6 6 2 7 M-4 -54 c-6 -1 -6 -10 1 -10 c5 0 6 6 2 7 M-24 -22 c-6 -1 -6 -10 1 -10 c5 0 6 6 2 7 M-6 -30 c-6 -1 -6 -10 1 -10 c5 0 6 6 2 7 M12 -20 c-6 -1 -6 -10 1 -10 c5 0 6 6 2 7" stroke="#d8c4b4" strokeWidth={2} />
    <path d="M24 -54 C16 -60 9 -56 10 -50 C15 -46 22 -47 26 -50 Z M56 -54 C64 -60 71 -56 70 -50 C65 -46 58 -47 54 -50 Z" fill={SHEEP_SKIN} strokeWidth={2} />
    <path d="M23 -50 C22 -66 58 -66 57 -50 C57 -34 50 -26 40 -26 C30 -26 23 -34 23 -50 Z" fill={SHEEP_SKIN} strokeWidth={2.2} />
    <path d="M22 -56 C18 -66 27 -73 33 -70 C36 -77 46 -77 48 -70 C55 -73 62 -65 58 -56 C53 -51 48 -52 46 -55 C42 -51 37 -52 34 -55 C31 -52 26 -52 22 -56 Z" fill={FLEECE} strokeWidth={2} />
    <Eyes x={40} y={-44} gap={8.5} r={3} />
    <Blush x={40} y={-37.5} gap={11.5} />
    <path d="M38 -37.5 h4 l-2 2.2 Z" fill="#c98a7a" stroke="none" />
    <path d="M37 -33 c1 1.8 5 1.8 6 0" strokeWidth={1.5} />
  </g>
);

const CHICK = "#fbd65f";

/** 병아리. 다리(legs)가 종종거린다 */
export const Chick = () => (
  <>
    <g data-part="legs">
      <path d="M-3 0 v-7 M5 0 v-7 M-5.5 0.5 h5.5 M2.5 0.5 h5.5" stroke="#e58a34" strokeWidth={2.4} />
    </g>
    <path d="M-12 -14 C-13 -28 -6 -37 4 -37 C13 -37 18 -30 17 -22 C19 -12 13 -4 2 -4 C-5 -4 -10 -7 -12 -11 C-15 -12 -19 -15 -20 -20 C-17 -20 -14 -18 -12 -14 Z" fill={CHICK} strokeWidth={2} />
    <path d="M4 -36.5 C2 -41 4 -43 6 -43 M5 -36.5 C6 -40 9 -41 11 -40" stroke="#e2a83a" strokeWidth={1.8} />
    <path d="M-8 -17 C-3 -21 3 -20 5 -14.5 C2 -8.5 -5 -8.5 -8 -17 Z" fill="#ffe18a" strokeWidth={1.5} />
    <path d="M15 -27 C19 -28 23.5 -26 23.5 -24.4 C22.5 -22 18 -21.5 15 -22.5 Z" fill={BEAK} strokeWidth={1.5} />
    <ellipse cx="7.5" cy="-21.5" rx="2.6" ry="1.8" fill={BLUSH} fillOpacity={0.7} stroke="none" />
    <Eye x={10} y={-27.5} r={2.3} />
  </>
);

/** 물고기. 가운데가 (0, 0)이고 오른쪽을 본다 */
export const Fish = ({ color }: { color: string }) => (
  <>
    <path d="M-13 0 C-18 -10 -26 -12 -29 -10 C-28 -5 -27 -3 -25 0 C-27 3 -28 5 -29 10 C-26 12 -18 10 -13 0 Z" fill={color} strokeWidth={1.9} />
    <path d="M-6 -8 C-3 -15 6 -15 8 -8 Z M-2 8 C0 13 5 13 7 8 Z" fill={color} strokeWidth={1.8} />
    <path d="M-17 0 C-9 -13 11 -13 19 0 C11 13 -9 13 -17 0 Z" fill={color} strokeWidth={2.1} />
    <path d="M-12 3.5 C-4 10 9 9 16 3 C8 6 -4 6 -12 3.5 Z" fill={SNOW} fillOpacity={0.55} stroke="none" />
    <path d="M4 -7 C1 -3 1 3 4 7 M-3 -3 c2 1.5 2 3.5 0 5 M-8 -2 c1.5 1 1.5 2.5 0 3.5" strokeWidth={1.5} strokeOpacity={0.45} />
    <Eye x={10} y={-2.5} r={2.5} />
  </>
);

export const Rabbit = () => (
  <>
    <circle cx="-25" cy="-11" r="7.5" fill={SNOW} strokeWidth={2} />
    <path d="M-23 -1 C-31 -18 -22 -35 -7 -36 L9 -36 C26 -34 31 -15 23 -1 C12 2 -12 2 -23 -1 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M-8 -28 C-12 -20 -4 -11 1 -9 C6 -11 14 -20 10 -28 Z" fill={SNOW} stroke="none" />
    <path d="M-17 -1 C-19 -8 -2 -9 -2 -2 C-2 2 -17 2 -17 -1 Z M19 -1 C21 -8 4 -9 4 -2 C4 2 19 2 19 -1 Z" fill={CREAM} strokeWidth={2} />
    <path d="M-7 -52 C-19 -68 -17 -88 -8 -89 C1 -88 3 -70 0 -54 Z M6 -54 C5 -72 12 -88 21 -86 C30 -82 22 -64 12 -51 Z" fill={CREAM} strokeWidth={2.2} />
    <path d="M-7 -59 C-13 -70 -11 -81 -8 -82 C-4 -81 -3 -70 -4 -58 Z M9 -58 C10 -70 14 -80 19 -80 C22 -77 18 -66 12 -56 Z" fill={PINK} stroke="none" />
    <path d="M-20 -42 C-20 -56 -9 -61 2 -61 C13 -61 24 -56 24 -42 C24 -30 13 -25 2 -25 C-9 -25 -20 -30 -20 -42 Z" fill={CREAM} strokeWidth={2.2} />
    <Eyes x={2} y={-43.5} gap={9.5} r={3.3} />
    <Blush x={2} y={-36.5} gap={14.5} r={3.4} />
    <path d="M0 -39 h4 l-2 2.4 Z" fill="#e88a94" stroke="none" />
    <path d="M-1.4 -34 C-0.4 -32.6 1.4 -32.8 2 -35 C2.6 -32.8 4.4 -32.6 5.4 -34" strokeWidth={1.4} />
  </>
);

const NAVY = "#51608a";

export const Penguin = () => (
  <>
    <path d="M-17 0 C-18 -6 -3 -7 -3 -1 C-3 2 -17 2 -17 0 Z M17 0 C18 -6 3 -7 3 -1 C3 2 17 2 17 0 Z" fill="#f6a94a" strokeWidth={1.8} />
    <path d="M-20 -38 C-34 -32 -37 -19 -31 -12 C-26 -13 -20 -20 -18 -28 Z M20 -38 C34 -32 37 -19 31 -12 C26 -13 20 -20 18 -28 Z" fill={NAVY} strokeWidth={2.2} />
    <path d="M-23 -8 C-28 -40 -24 -70 0 -70 C24 -70 28 -40 23 -8 C14 1 -14 1 -23 -8 Z" fill={NAVY} strokeWidth={2.2} />
    <path d="M-15 -8 C-19 -26 -13 -36 0 -36 C13 -36 19 -26 15 -8 C8 -1 -8 -1 -15 -8 Z" fill={SNOW} stroke="none" />
    <path d="M0 -57 C-5 -64 -18 -61 -17 -50 C-16 -40 -7 -37 0 -37 C7 -37 16 -40 17 -50 C18 -61 5 -64 0 -57 Z" fill={SNOW} stroke="none" />
    <Eyes y={-51} gap={8} r={3} />
    <Blush y={-45} gap={11.5} r={2.8} />
    <path d="M-4.5 -47 C-3 -49.5 3 -49.5 4.5 -47 C3 -43 -3 -43 -4.5 -47 Z" fill={BEAK} strokeWidth={1.6} />
    <path d="M-20 -38 C-8 -32 8 -32 20 -38 C22 -35 22 -32 20 -30 C8 -24 -8 -24 -20 -30 C-22 -32 -22 -35 -20 -38 Z" fill={CORAL} strokeWidth={2} />
    <path d="M8 -28 C10 -22 9 -16 7 -12 L16 -13 C18 -18 18 -25 16 -31 Z" fill={CORAL} strokeWidth={2} />
    <path d="M8 -15.5 l8.5 -1" stroke={CREAM} strokeWidth={2} />
  </>
);

const CAPYBARA = "#c99f76";
const CAPYBARA_DARK = "#ab8260";

/** 물에 몸을 담근 카피바라. 머리에 유자를 얹었다 */
export const Capybara = () => (
  <>
    <ellipse cx="2" cy="0" rx="50" ry="10" stroke={SNOW} strokeWidth={2.2} strokeOpacity={0.85} />
    <path d="M-38 1 C-43 -20 -32 -36 -12 -38 C6 -39 24 -34 32 -22 C36 -12 36 -4 33 1 C14 4 -20 4 -38 1 Z" fill={CAPYBARA} strokeWidth={2.2} />
    <path d="M-28 -22 l4.5 2.5 M-19 -29 l4.5 2.5 M-15 -16 l4.5 2.5 M-29 -11 l4.5 2.5 M-6 -26 l4 2" strokeWidth={1.7} strokeOpacity={0.3} />
    <path d="M6 -42 C1 -51 11 -55 16 -48 Z M35 -48 C38 -55 47 -52 44 -44 Z" fill={CAPYBARA_DARK} strokeWidth={2} />
    <path d="M0 -20 C-1 -40 11 -49 27 -49 C44 -49 54 -39 53 -22 C52 -8 42 -3 27 -3 C11 -3 1 -8 0 -20 Z" fill={CAPYBARA} strokeWidth={2.2} />
    <path d="M14 -20 C14 -29 21 -32 28 -32 C36 -32 43 -29 43 -20 C43 -10 36 -7 28 -7 C21 -7 14 -10 14 -20 Z" fill={CAPYBARA_DARK} strokeWidth={1.8} strokeOpacity={0.7} />
    <path d="M23.5 -26 v-1.4 M33.5 -26 v-1.4" strokeWidth={3} />
    <path d="M24 -15 C25 -13.2 27.4 -13.4 28.5 -16 C29.6 -13.4 32 -13.2 33 -15" strokeWidth={1.7} />
    <path d="M5 -31 c2.6 -3 6 -3 8 0 M44 -31 c2.6 -3 6 -3 8 0" strokeWidth={2.3} />
    <Blush x={28} y={-23} gap={19} r={3.2} />
    <circle cx="26" cy="-57" r="10.5" fill="#fbcf57" strokeWidth={2} />
    <path d="M26 -67 C28 -73 35 -74 39 -71 C36 -66 31 -65 26 -67 Z" fill="#7fbf7a" strokeWidth={1.6} />
  </>
);

const FROG = "#9bd08a";

export const Frog = () => (
  <>
    <path d="M-20 -1 C-31 -1 -33 -13 -22 -16 L-13 -12 Z M20 -1 C31 -1 33 -13 22 -16 L13 -12 Z" fill="#84c078" strokeWidth={2} />
    <path d="M-20 -1 C-26 -10 -24 -28 0 -28 C24 -28 26 -10 20 -1 C10 2 -10 2 -20 -1 Z" fill={FROG} strokeWidth={2.2} />
    <path d="M-12 -2 C-14 -12 -8 -15 0 -15 C8 -15 14 -12 12 -2 C6 0 -6 0 -12 -2 Z" fill="#e9f5cf" stroke="none" />
    <path d="M-15 0.5 C-17 -4 -8 -5 -7 0.5 Z M15 0.5 C17 -4 8 -5 7 0.5 Z" fill={FROG} strokeWidth={1.7} />
    <circle cx="-11" cy="-29" r="8.5" fill={FROG} strokeWidth={2.2} />
    <circle cx="11" cy="-29" r="8.5" fill={FROG} strokeWidth={2.2} />
    <circle cx="-11" cy="-29.5" r="5.8" fill={SNOW} stroke="none" />
    <circle cx="11" cy="-29.5" r="5.8" fill={SNOW} stroke="none" />
    <Eyes y={-29} gap={10.6} r={3.7} />
    <path d="M-7 -18.5 C-3 -15 3 -15 7 -18.5" strokeWidth={1.9} />
    <Blush y={-18.5} gap={15.5} />
  </>
);

export const Seagull = () => (
  <>
    <path d="M-3 0 v-11 M7 0 v-11 M-3 0 l5 0.5 M7 0 l5 0.5" stroke={BEAK} strokeWidth={2.8} />
    <path d="M-22 -26 L-37 -24 C-35 -19 -28 -16 -19 -17 Z" fill="#4d5570" strokeWidth={1.9} />
    <path d="M-25 -24 C-22 -38 -5 -42 8 -37 C11 -50 34 -51 35 -35 C35 -27 29 -23 23 -21 C15 -7 -18 -6 -25 -24 Z" fill={SNOW} strokeWidth={2.2} />
    <path d="M-27 -26 C-15 -37 5 -37 12 -26 C4 -15 -15 -15 -27 -26 Z" fill="#c3cbdb" strokeWidth={1.9} />
    <path d="M-16 -23 c6 3 14 3 19 0 M-12 -28 c5 2 11 2 15 0" strokeWidth={1.5} strokeOpacity={0.4} />
    <path d="M33 -38 C39 -39 46 -36 46 -34 C45 -31 38 -30 33 -32 Z" fill={BEAK} strokeWidth={1.8} />
    <ellipse cx="22" cy="-31" rx="3" ry="2" fill={BLUSH} fillOpacity={0.65} stroke="none" />
    <Eye x={26} y={-38.5} r={2.5} />
  </>
);

export const Starfish = () => (
  <>
    <path d="M0 -27 C4 -26 4 -18 6.5 -16 C9.5 -14 18 -15 19.5 -11.5 C20.5 -8 12.5 -4 11.5 -1 C10.5 2 14.5 9.5 11.5 12 C8.5 14 3.5 8 0 8 C-3.5 8 -8.5 14 -11.5 12 C-14.5 9.5 -10.5 2 -11.5 -1 C-12.5 -4 -20.5 -8 -19.5 -11.5 C-18 -15 -9.5 -14 -6.5 -16 C-4 -18 -4 -26 0 -27 Z" fill="#f8ab55" strokeWidth={2} />
    <path d="M0 -21 h0.01 M-14 -11 h0.01 M14 -11 h0.01 M-9 8 h0.01 M9 8 h0.01 M0 -15.5 h0.01" stroke="#ffd79c" strokeWidth={2.8} />
    <Eyes y={-7} gap={4.6} r={1.9} />
    <path d="M-2 -2.5 c1 1.4 3 1.4 4 0" strokeWidth={1.3} />
    <Blush y={-3.8} gap={8} r={2} />
  </>
);
