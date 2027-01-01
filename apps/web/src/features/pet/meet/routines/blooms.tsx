import { heldNode } from "@/features/pet/heldProp";
import type { IRoutine, IRoutineStand, TPathKey } from "@/features/pet/routine";
import { easeOut } from "@/features/pet/timing";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { BloomHead } from "@/features/pet/meet/venueArt";
import { bloomScale, BOUQUET_BUCKETS, BOUQUET_STEM, FLOWER_PICKS, pickAt, SUNFLOWER_PICKS, sunflowerScale } from "@/features/pet/meet/venueBeds";
import { guide } from "./hold";
import { sumOf } from "./pick";

const centerOf = (venue: "park" | "farm", id: string) => OUTDOORS[venue].toys.find(toy => toy.id === id)!;
const [BED, FIELD] = [centerOf("park", "flowers"), centerOf("farm", "sunflowers")];

/** 밭에서 고른 꽃 하나의 옆에 선다 */
const besideBloom = (picks: typeof FLOWER_PICKS, bed: { x: number; ground: number }, stand: Omit<IRoutineStand, "at">): Pick<IRoutine, "stand" | "target"> => ({
  stand: { ...stand, at: value => pickAt(picks, value).x - bed.x },
  target: value => ({ x: pickAt(picks, value).x, ground: pickAt(picks, value).y }),
});

const SCENT = { cup: 0.62, near: 1, breath: 1.3, out: 2.2, free: 2.7 } as const;

/**
 * 꽃 구경하기. 한 송이 앞에 쪼그려 앉아 꽃송이를 밑에서 받쳐 얼굴 쪽으로 살짝 당기고, 눈을 감고 깊게 들이마신다.
 * 숨을 내쉬며 어깨가 풀리고, 꽃을 놓아주면 혼자 흔들린다
 */
export const flowers: IRoutine = {
  seconds: 3.9,
  hit: SCENT.breath,
  ...besideBloom(FLOWER_PICKS, BED, { out: 52 }),
  play(m) {
    const { t, side } = m;
    const { cup, near, breath, out, free } = SCENT;
    const bloom = pickAt(FLOWER_PICKS, m.value);
    const k = bloomScale(bloom.roll);
    const down = m.hold(0.06, free + 0.3, 0.46, 0.5);
    const close = m.hold(near - 0.1, out - 0.1, 0.3, 0.3);
    const inhale = m.hold(breath, breath + 0.56, 0.5, 0.3);
    const sigh = m.hold(breath + 0.7, free, 0.3, 0.3);
    const glad = m.hold(free + 0.46, 3.7, 0.2, 0.2);

    m.pose(
      sumOf(
        [{ crouch: 41, bow: 10, bend: 5, shift: 4, knees: 0.7, turn: 0.24, tilt: 0.04 }, down],
        [{ bow: 13, bend: 7, headX: 5, headY: 4, tilt: 0.1 }, close],
        [{ stretch: 0.035, headY: -3, bow: -3 }, inhale],
        [{ stretch: -0.02, tilt: 0.05, bend: -3, headY: 1 }, sigh],
        [{ tilt: 0.06 * Math.sin(t * 8), rise: 2 * Math.abs(Math.sin(t * 8)) }, glad],
      ),
      6,
    );

    /** 꽃송이를 얼굴 쪽으로 당긴 정도(높이 1마다 밀린 거리) */
    const pulled = -side * (0.2 * m.hold(near - 0.16, free - 0.1, 0.3, 0.1) + 0.03 * inhale);
    const head = { x: bloom.x + pulled * 32 * k, y: bloom.y - 32 * k };
    const under = m.spot(head.x + side * 2, head.y + 7 * k);
    guide(m, "near", [[0.04, m.hang("near")], [0.3, m.body(50, 122)], [cup, under, easeOut], [free, under], [free + 0.24, m.body(50, 124)], [free + 0.52, m.hang("near")]], { layer: 1 });
    const knee = m.body(-13, 142);
    guide(m, "far", [[0.2, m.hang("far")], [0.56, knee], [free, knee], [free + 0.5, m.hang("far")]]);
    m.tell({ bloom: bloom.index, lean: pulled });

    if (m.passed(cup)) m.sound("rustle", { loudness: 0.3 });
    if (m.passed(breath + 0.04)) m.sound("whisk", { loudness: 0.2 });
    if (m.passed(breath + 0.66)) m.emit("heart", m.body(20, 24), { vx: 10, vy: -40, size: 0.8 });
    if (m.passed(free)) m.emit("flower", m.spot(head.x, head.y - 8), { vx: 20, vy: -60, size: 0.6 });
    if (m.passed(free + 0.56)) m.emit("note", m.body(-28, 14), { vx: -10, vy: -40, size: 0.8 });

    if (t < free + 0.3) m.look({ x: head.x, y: head.y }, m.span(0, 0.2));
    if (t > near + 0.1 && t < out - 0.04) m.shut();
    m.face(sigh > 0.3 ? "tender" : glad > 0.3 ? "happy" : undefined);
    m.lens(0.55 * m.hold(0.1, free + 0.1, 0.7, 0.6), { x: m.stood.x + side * 24 * m.scale, y: m.stood.ground - 90 * m.scale });
  },
};

const TALL = { touch: 0.7, measure: 1.24, tiptoe: 1.66, give: 2.36, lean: 2.86, done: 3.9 } as const;

/**
 * 해바라기 구경하기. 꽃을 올려다보며 꽃잎을 만져 보고, 제 머리에 손을 얹어 꽃과 키를 잰다. 까치발로 버티다 휘청이고는 웃고,
 * 해바라기에 기대 이마에 손차양을 만들고 같이 해를 본다
 */
export const sunflowers: IRoutine = {
  seconds: 4.6,
  hit: TALL.touch,
  umbrella: "aside",
  ...besideBloom(SUNFLOWER_PICKS, FIELD, { out: 54, front: 56 }),
  play(m) {
    const { t, side } = m;
    const { touch, measure, tiptoe, give, lean, done } = TALL;
    const bloom = pickAt(SUNFLOWER_PICKS, m.value);
    const k = sunflowerScale(bloom.roll);
    const admire = m.hold(0.1, measure - 0.2, 0.3, 0.2);
    const sizing = m.hold(measure - 0.1, give, 0.24, 0.2);
    const tall = m.hold(tiptoe, give - 0.1, 0.16, 0.1);
    const totter = tall * Math.sin(t * 21);
    const drop = m.hold(give, give + 0.1, 0.06, 0.2);
    const laugh = m.hold(give + 0.1, lean - 0.1, 0.12, 0.2);
    const cuddle = m.hold(lean, done, 0.3, 0.34);
    const sway = Math.sin((t - lean) * 3.2);

    m.pose(
      sumOf(
        [{ headY: -2, bend: 2, lean: 0.02, rise: 2 }, admire],
        [{ stretch: 0.03, headY: -2 }, sizing],
        [{ rise: 9, stretch: 0.03, lean: 0.016 * totter, bend: 1.6 * totter }, tall],
        [{ crouch: 9, bow: 4, stretch: -0.03 }, drop],
        [{ bow: 4, headY: 2 + Math.sin(t * 19), tilt: -0.05 }, laugh],
        [{ bend: 9, shift: 9, lean: 0.05 + 0.014 * sway, tilt: 0.13, headX: 4, rise: 1 }, cuddle],
      ),
      7,
    );

    const swayed = side * (0.05 * m.hold(touch, touch + 0.2, 0.08, 0.3) * Math.sin(t * 16) - 0.05 * cuddle + 0.016 * sway * cuddle);
    const head = { x: bloom.x + swayed * 106 * k, y: bloom.y - 106 * k };
    const petal = m.spot(head.x - side * 13 * k, head.y + 5);
    const over = m.spot(head.x - side * 12 * k, head.y - 2);
    // 눈이 부셔서 이마에 손차양을 만든다.
    const shade = m.body(19, 25);
    guide(m, "near", [[0.06, m.hang("near")], [0.34, m.body(54, 96)], [touch - 0.02, petal, easeOut], [touch + 0.24, petal], [measure, over], [give, over], [give + 0.2, m.body(52, 92)], [lean + 0.1, shade], [done, shade], [done + 0.24, m.body(50, 106)], [done + 0.5, m.hang("near")]], { elbow: t > lean + 0.06 && t < done ? 1.25 : undefined, elbowHz: 11 });
    // 머리 위에 손바닥을 눕혀 키를 잰다.
    const crown = m.body(-3, 4);
    const giggle = m.body(-6, 66);
    guide(m, "far", [[measure - 0.3, m.hang("far")], [measure - 0.14, m.body(-54, 66)], [measure + 0.06, crown], [give - 0.04, crown], [give + 0.14, m.body(-50, 56)], [give + 0.3, giggle], [lean - 0.06, giggle], [lean + 0.14, m.body(-44, 92)], [lean + 0.34, m.hang("far")]], { layer: t > give + 0.14 ? 2 : 1, elbowHz: 11 });
    m.tell({ bloom: bloom.index, lean: swayed });

    if (m.passed(touch)) m.sound("rustle", { loudness: 0.4 });
    if (m.passed(measure + 0.1)) m.emit("question", m.body(-30, 6), { vx: -8, vy: -26, size: 0.8 });
    if (m.passed(tiptoe + 0.3)) m.emit("sweat", m.body(-26, 20), { vx: -14, vy: -18, size: 0.7 });
    if (m.passed(give + 0.04)) m.sound("thud", { loudness: 0.2 });
    if (m.passed(lean + 0.3)) m.emit("heart", m.spot(head.x - side * 14, head.y - 26), { vy: -40, size: 0.9 });
    for (const [i, at] of [lean + 0.4, lean + 0.6].entries()) if (m.passed(at)) m.emit("sparkle", m.spot(head.x + (i ? 26 : -30), head.y - 14), { vy: -24, size: 0.7 });

    if (t < give) m.look(head, m.span(0, 0.24) * (tall > 0.3 ? 1.2 : 1));
    else if (t > lean && t < done) m.look({ x: m.stood.x + side * 50, y: m.stood.ground - 360 * m.scale });
    if (laugh > 0.4) m.shut();
    m.face(tall > 0.3 ? "focus" : laugh > 0.3 ? "happy" : cuddle > 0.3 ? "tender" : undefined);
    m.lens(0.3 * m.hold(0.1, done, 0.7, 0.6), { x: m.stood.x + side * 24 * m.scale, y: m.stood.ground - 130 * m.scale });
  },
};

const TINTS = [["#f6cf5f", "#f7b2c4", "#fff6ec"], ["#f08a7c", "#fff6ec", "#b9a4e6"]] as const;
/** 한 송이는 쥔 자리에서 위로 뻗은 꽃대다 */
const stemOf = (x: number, lean: number, color: string, key?: number) => (
  <g key={key} transform={`translate(${x} 0) rotate(${lean})`}>
    <path d="M0 9 C1 -4 -1 -14 0 -22" stroke="#5f9a5c" strokeWidth={2.4} />
    <BloomHead x={0} y={-27} r={9} color={color} turn={lean} />
  </g>
);
const ONES = TINTS.map((tints, set) => tints.map((color, i) => heldNode(`stem-${set}-${i}`, stemOf(0, 0, color))));
const LEANS = [-24, 22, 0] as const;
const BUNCHES = TINTS.map((tints, set) => tints.map((_, last) => heldNode(`bunch-${set}-${last}`, <>{tints.slice(0, last + 1).map((color, i) => stemOf(LEANS[i]! * 0.08, LEANS[i]!, color, i))}</>)));
const PICKS = [0.52, 1.28, 2.04] as const;
const BUNCH = { sniff: 2.84, show: 3.64, back: 4.84 } as const;

/**
 * 꽃 고르기. 가게 옆 양동이에서 한 송이씩 뽑아 먼저 빛깔을 보고 반대쪽 손에 모은다. 세 송이가 모이면 얼굴을 묻어 향을 맡고,
 * 앞으로 쭉 내밀어 다발을 견줘 본 뒤 양동이에 돌려 꽂는다
 */
export const bouquet: IRoutine = {
  seconds: 5.44,
  hit: PICKS[0],
  onlook: [{ do: "clap", from: BUNCH.show, to: BUNCH.back }],
  busy: BUNCH.show,
  stand: { out: 56, front: 4, at: value => BOUQUET_BUCKETS[value % 2]! },
  target: (value, toy) => ({ x: toy.x + BOUQUET_BUCKETS[value % 2]!, ground: toy.ground }),
  play(m) {
    const { t, side } = m;
    const { sniff, show, back } = BUNCH;
    const set = Math.abs(Math.round(m.value)) % 2;
    const reach = Math.max(...PICKS.map(at => m.hold(at - 0.08, at + 0.04, 0.2, 0.24)), m.hold(back - 0.14, back + 0.04, 0.24, 0.3));
    const pondering = Math.max(...PICKS.map(at => m.hold(at + 0.26, at + 0.34, 0.1, 0.12)));
    const smelling = m.hold(sniff, show - 0.24, 0.24, 0.24);
    const inhale = m.hold(sniff + 0.16, show - 0.3, 0.3, 0.2);
    const showing = m.hold(show, back - 0.5, 0.26, 0.26);
    const wag = Math.sin((t - show) * 6.4) * showing;

    m.pose(
      sumOf(
        [{ bend: 10, shift: 6, bow: 6, crouch: 8, turn: 0.26, tilt: 0.05 }, reach],
        [{ tilt: -0.07, headY: 1, bend: -2 }, pondering],
        [{ bow: 8, headY: 5, tilt: 0.06, bend: -2 }, smelling],
        [{ stretch: 0.025, headY: -1.5 }, inhale],
        [{ bend: 4 + 3 * wag, tilt: 0.1 * wag, rise: 2, lean: 0.02 }, showing],
      ),
      7,
    );

    const stems = m.spot(m.toy.x + BOUQUET_BUCKETS[set]!, m.toy.ground - BOUQUET_STEM + 4);
    const fist = m.path([[sniff - 0.1, m.body(-3, 104)], [sniff + 0.14, m.body(0, 96)], [show - 0.14, m.body(0, 96)], [show + 0.2, m.body(36, 88)], [back - 0.5, m.body(36, 88)], [back - 0.3, m.body(34, 98)]]);
    const gather = { x: fist.x + side * 5, y: fist.y - 2 };
    guide(
      m,
      "near",
      [
        [0.03, m.hang("near")],
        [0.26, m.body(52, 92)],
        ...PICKS.flatMap((at, i): TPathKey[] => [...(i ? [[at - 0.12, m.body(28, 126)] satisfies TPathKey] : []), [at - 0.03, stems, easeOut], [at + 0.03, stems], [at + 0.2, m.body(44, 74)], [at + 0.32, m.body(38, 74)], [at + 0.42, m.body(26, 62)], ...(i < 2 ? [[at + 0.52, gather] satisfies TPathKey] : [])]),
        [sniff - 0.2, gather],
        [show - 0.14, gather],
        [show + 0.04, m.body(22, 132)],
        [show + 0.24, m.hang("near")],
        [back - 0.56, m.hang("near")],
        [back - 0.34, m.body(46, 100)],
        [back - 0.02, stems],
        [back + 0.05, stems],
        [back + 0.5, m.hang("near")],
      ],
      { layer: t > PICKS[0] && t < back ? 1 : 0, hz: 10, elbow: PICKS.some((at, i) => t > at + 0.26 && t < (i < 2 ? at + 0.53 : show - 0.1)) ? 0.5 : undefined, elbowHz: 12 },
    );
    guide(m, "far", [[PICKS[0] - 0.1, m.hang("far")], [PICKS[0] + 0.24, fist], [back - 0.34, fist], [back - 0.04, m.hang("far")]], { layer: 2, elbow: t > PICKS[0] && t < show - 0.1 ? 0.45 : undefined, elbowHz: 11 });

    const size = 0.72 / m.scale;
    for (const [i, at] of PICKS.entries()) if (t >= at && t < at + 0.48) m.carry("near", ONES[set]![i]!, { follow: 0, scale: size, grip: "pinch", angle: 0.5 * m.hold(at + 0.2, at + 0.34, 0.16, 0.12) * Math.sin((t - at) * 12) });
    const count = PICKS.filter(at => t >= at + 0.48).length;
    const bunchHand = t < back - 0.34 ? "far" : "near";
    if (count && t < back) m.carry(bunchHand, BUNCHES[set]![count - 1]!, { follow: 0, scale: size, grip: "wrap", angle: 0.12 * wag + 0.12 * showing });

    for (const [i, at] of PICKS.entries()) if (m.passed(at)) m.sound("rustle", { loudness: 0.45, step: i });
    if (m.passed(sniff + 0.5)) m.emit("heart", m.body(20, 26), { vx: 10, vy: -44 });
    if (m.passed(show + 0.16)) for (const out of [14, 40, 62]) m.emit("sparkle", m.body(out, 40), { vx: out - 38, vy: -30, size: 0.6 });
    if (m.passed(show + 0.3)) m.sound("twinkle", { loudness: 0.3 });
    if (m.passed(back)) m.sound("rustle", { loudness: 0.35 });

    if (reach > 0.4) m.look({ x: m.target.x, y: m.toy.ground - 60 });
    else if (t > PICKS[0] && t < sniff) m.look({ x: m.stood.x + side * 40 * m.scale, y: m.stood.ground - 150 * m.scale }, 1.2);
    else if (showing > 0.3) m.look({ x: m.stood.x + side * 50 * m.scale, y: m.stood.ground - 130 * m.scale }, 1.1);
    if (smelling > 0.6) m.shut();
    m.face(t > sniff + 0.4 && t < back - 0.4 ? "tender" : pondering > 0.5 ? "smile" : undefined);
    m.lens(0.42 * m.hold(0.1, back - 0.2, 0.7, 0.6), { x: m.stood.x + side * 18 * m.scale, y: m.stood.ground - 125 * m.scale });
  },
};
