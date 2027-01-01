// 캐릭터의 몸 치수. 4.5등신이고 남녀가 같은 몸을 쓴다. 그림판은 200 x 220, 가운데가 x = 100, 발바닥이 y = 211이다.
// 가로 치수는 모두 가운데에서 잰 거리라서 그릴 때 100에 더하거나 뺀다. 옷, 머리, rig.ts가 모두 여기서 읽는다.
import { n2 } from "./draw.js";

export const CX = 100;
export const GROUND = 211;
/** 머리카락을 뺀 정수리 */
export const CROWN = 11;
const HEADS = 4.5;

const h = (GROUND - CROWN) / HEADS;
// 등신이 작을수록 머리가 둥글고 목이 짧다. 6.4등신에서 0, 3.2등신에서 1이다.
const round = Math.min(1, Math.max(0, (6.4 - HEADS) / 3.2));
const a = h * (0.42 + 0.05 * round);
const chin = CROWN + h;
const nl = h * (0.15 - 0.06 * round);
const nw = a * (0.29 - 0.03 * round) * 1.04;
const ys = chin + nl;
const sw = h * (0.12 + 0.06 * HEADS) * 1.06;
const below = GROUND - ys;
const L = below * (0.4 + 0.025 * HEADS);
const torso = below - L;
const yc = ys + torso;
const yw = ys + torso * 0.5;
const yh = ys + torso * 0.84;
const ww = sw * 0.76;
const hw = sw * 0.91;

const ua = sw * 0.205;
const ea = ua * 0.84;
const wr = ua * 0.59;
// 옷의 품은 팔의 굵기(ua)와 따로 잰다. 같이 키우면 두꺼운 겉옷의 소매가 팔보다 더 부푼다.
const ease = sw * 0.16;
const armL = torso;
const ex = sw * 1.07;
const ye = ys + armL * 0.5;
const wx = sw * 1.175;
const ywr = ys + armL * 0.98;
const hl = Math.max(h * (0.3 - 0.04 * round), torso * 0.17);
const hd = wr * 2.6;

const hipX = hw * 0.5;
const th = hw * 0.47;
const kn = th * 0.6;
const cf = th * 0.64;
const an = th * 0.37;
const kx = hipX * 0.94;
const ax = hipX * 0.88;
const yk = yc + L * 0.47;
const footH = L * 0.125;
const ya = GROUND - footH;

const ew = a * (0.41 + 0.07 * round);
const eh = h * (0.125 + 0.035 * round);
const ecx = a * 0.45;
const ecy = CROWN + h * (0.612 + 0.01 * round);

/**
 * 그림에 쓰는 치수. 이름은 짧게 적고 뜻은 아래와 같다.
 * h 머리 높이, a 머리 너비의 반, chin 턱 끝, nl 목 길이, nw 목 너비의 반, ys 어깨선, sw 어깨 너비의 반
 * torso 어깨에서 가랑이까지, yw 허리, yh 골반, yc 가랑이, ww 허리 너비의 반, hw 골반 너비의 반, L 다리 길이
 * ua, ea, wr 위팔, 팔꿈치, 손목의 굵기의 반, ease 옷의 품을 재는 단위. ex, ye 팔꿈치 자리, wx, ywr 손목 자리, armL 팔 길이, hl, hd 손의 길이와 너비
 * hipX 다리 가운데, th, kn, cf, an 허벅지, 무릎, 종아리, 발목의 굵기의 반. kx, yk 무릎 자리, ax, ya 발목 자리, footH 발 높이
 * ew, eh 눈의 너비와 높이, ecx, ecy 눈 가운데
 */
export const M = { h, a, chin, round, nl, nw, ys, sw, torso, yw, yh, yc, ww, hw, L, ua, ea, wr, ease, ex, ye, wx, ywr, armL, hl, hd, hipX, th, kn, cf, an, kx, yk, ax, ya, footH, ew, eh, ecx, ecy };

/** 머리 높이의 k배만큼 정수리에서 내려온 y */
export const hy = (k) => CROWN + h * k;
/** 가운데에서 dx만큼 떨어진 점을 path에 적는다. 양수가 화면 오른쪽이다 */
export const q = (dx, y) => `${n2(CX + dx)} ${n2(y)}`;

export const HEAD_CENTER = [CX, CROWN + h * 0.5];
/** 고개를 기울이고 끄덕이는 중심. 턱 바로 밑이다 */
export const NECK = [CX, chin + nl * 0.2];
/** 팔이 도는 어깨 관절. 왼쪽 것이고 오른쪽은 뒤집어 쓴다 */
export const SHOULDER = [CX - sw + ua * 0.8, ys + ua * 0.8];
export const ELBOW = [CX - ex, ye];

const handAt = (wrist, toward, far) => {
  const long = Math.hypot(toward[0], toward[1]);
  return [wrist[0] + (toward[0] / long) * far, wrist[1] + (toward[1] / long) * far];
};

/**
 * 팔의 자세마다 팔꿈치와 손목이 놓이는 자리. 왼팔 기준이다.
 * down은 내린 팔, hold는 한 손에 물건을 든 팔, front는 두 손으로 배 앞에 든 팔, nibble은 두 손으로 입에 가져간 팔이다.
 * 앞으로 내민 아래팔은 짧게 보여서 실제 길이보다 짧게 잡는다
 */
export const ARM_POSES = {
  down: { elbow: [CX - ex, ye], wrist: [CX - wx, ywr] },
  hold: { elbow: [CX - ex - 2.6, ye - 3], wrist: [CX - ex - 9.8, ye - 23.5] },
  front: { elbow: [CX - ex - 0.6, ye - 2], wrist: [CX - 12.2, yw + 1.6] },
  nibble: { elbow: [CX - ex - 1.6, ye - 6], wrist: [CX - 9.4, chin + 12.6] },
};
/** 자세마다 손 가운데가 놓이는 자리 */
export const HANDS = Object.fromEntries(
  Object.entries(ARM_POSES).map(([pose, { elbow, wrist }]) => [pose, pose === "down" ? [wrist[0], wrist[1] + hl * 0.5] : handAt(wrist, [wrist[0] - elbow[0], wrist[1] - elbow[1]], 2.4)]),
);
export const HOLD_HAND = HANDS.hold;
export const FRONT_HAND = HANDS.front;
export const NIBBLE_HAND = HANDS.nibble;

/** 손에 든 물건은 옛 그림판 크기로 그려 둔 것이라 이만큼 줄여 쥔다 */
export const ITEM_SCALE = 0.5;
/** 두 손으로 든 물건의 가운데 */
export const FRONT_CENTER = [CX, yw + 0.6];
/** 입에 가져간 음식을 쥔 자리 */
export const NIBBLE_AT = [CX, chin + 13.6];

export const EYE = [CX - ecx, ecy];
export const BROW_Y = ecy - eh * 1.28;
export const NOSE_Y = hy(0.75);
export const MOUTH_Y = hy(0.858);
export const CHEEK = [CX - a * 0.62, hy(0.785)];
export const EAR = [CX - a * 1.04, hy(0.6)];

/** 앉으면 허벅지가 이쪽으로 나와서 짧아 보인다. 이 높이부터 무릎까지를 이 비율로 접는다 */
export const SEAT_FROM = yc - L * 0.08;
export const SEAT_FOLD = 0.42;
/** 앉았을 때 엉덩이가 내려가는 높이. 발이 바닥에 남으려면 몸을 이만큼 내려야 한다 */
export const SEAT_DROP = (yk - SEAT_FROM) * (1 - SEAT_FOLD);
/** 바닥에 무릎을 꿇었을 때 엉덩이가 내려가는 높이. 꿇은 무릎이 서 있을 때의 발바닥 높이에 닿는다 */
export const KNEEL_DROP = L * 0.74;
