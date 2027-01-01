import { INK } from "@/features/pet/components/PetIcons";

/** 줍도감 그림이 같이 쓰는 색과 조각. viewBox는 48이고 선은 Doodle이 정한 굵기다 */

export const LEAF = "#7cc576";
export const GOLD = "#f6cf5f";
const BLUSH = "#ffb3b8";

export const Eye = ({ x, y, r = 1.9 }: { x: number; y: number; r?: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />
    <circle cx={x + r * 0.3} cy={y - r * 0.35} r={r * 0.36} fill="#ffffff" stroke="none" />
  </>
);

export const Blush = ({ x, y }: { x: number; y: number }) => <ellipse cx={x} cy={y} rx="2.2" ry="1.4" fill={BLUSH} stroke="none" />;

export const Shine = ({ d }: { d: string }) => <path d={d} stroke="#ffffff" strokeWidth={2.2} />;

/** 드문 것에 다는 네모난 반짝이 */
export const Glint = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <path
    d={`M${x} ${y - 4.6 * k}l${1.3 * k} ${3.3 * k} ${3.3 * k} ${1.3 * k}-${3.3 * k} ${1.3 * k}-${1.3 * k} ${3.3 * k}-${1.3 * k}-${3.3 * k}-${3.3 * k}-${1.3 * k} ${3.3 * k}-${1.3 * k}Z`}
    fill="#fff6c9"
    strokeWidth={1.8}
  />
);
