import { heldArt } from "@/features/pet/heldProp";
import { easeIn, easeOut, track } from "@/features/pet/timing";
import { capybara } from "./petting";
import { bucket } from "./plays";
import type { TRoutines } from "./types";

// 달걀의 가운데가 (0, 0)이다. 갈색으로 익은 온천 달걀이라 껍질과 속살의 색이 뚜렷이 갈린다.
const SHELL = "#dcae84";
const SHELL_SHADE = "#bd8a66";
const WHITE = "#fffaf0";
const WHITE_SHADE = "#e3d9dc";
const YOLK = "#f6b73c";
const YOLK_SHADE = "#dd9231";
const WHOLE = "M0 -9.6 C4.6 -9.6 7.5 -3.4 7.5 1.4 C7.5 6 4.3 9 0 9 C-4.3 9 -7.5 6 -7.5 1.4 C-7.5 -3.4 -4.6 -9.6 0 -9.6 Z";
const UNDER = "M-7.2 3 C-3.4 5.4 3.4 5.4 7.2 3 C6.6 6.8 3.8 9 0 9 C-3.8 9 -6.6 6.8 -7.2 3 Z";
const face = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const shade = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const line = (d: string, width = 0.7) => `<path d="${d}" fill="none" stroke-width="${width}"/>`;
const shell = face(WHOLE, SHELL) + shade(UNDER, SHELL_SHADE);
const bare = face(WHOLE, WHITE) + shade(UNDER, WHITE_SHADE);
const CRACK = "M-5.8 -4.2 L-3.6 -2.6 L-2.4 -5 L-0.4 -2.2 L1.4 -4.6 L3 -2 L5.6 -3.4";

const EGG = heldArt("egg", shell);
const EGG_TAPPED = heldArt("egg-tapped", shell + line("M0.4 -9 L-0.8 -6.4 L1.2 -5 L-0.4 -2.6"));
const EGG_CRACKED = heldArt("egg-cracked", shell + line(`${CRACK} M-2.4 -5 L-1.6 -8 M1.4 -4.6 L2.4 -7.6 M-0.4 -2.2 L-1 1.2 L0.8 3 M3 -2 L3.6 0.6`));
const EGG_OPEN = heldArt(
  "egg-open",
  bare +
    face("M-7 -1.6 L-4.8 0 L-3 -2 L-1 0.4 L1.2 -1.6 L3.2 0.4 L5 -1.4 L7.1 -0.8 C7.4 0 7.5 0.8 7.5 1.4 C7.5 6 4.3 9 0 9 C-4.3 9 -7.5 6 -7.5 1.4 C-7.5 0.4 -7.3 -0.6 -7 -1.6 Z", SHELL) +
    shade(UNDER, SHELL_SHADE),
);
const EGG_CUP = heldArt("egg-cup", bare + face("M-7.1 3.6 L-4.6 2.6 L-2.8 4.4 L-0.6 2.8 L1.6 4.6 L3.8 2.8 L7 3.8 C6.2 7 3.6 9 0 9 C-3.6 9 -6.2 7 -7.1 3.6 Z", SHELL));
const EGG_BARE = heldArt("egg-bare", bare);
// 위에서부터 베어 먹는다. 베인 자리에 이빨 자국이 남고 노른자가 보인다.
const EGG_BITTEN = heldArt(
  "egg-bitten",
  face("M-7 -1.4 C-6 -4 -4.4 -4.6 -3.2 -3.2 C-2.2 -5 0.4 -5.2 1.2 -3.4 C2.6 -5 5.4 -4.4 6.6 -2.4 C7.3 -0.8 7.5 0.4 7.5 1.4 C7.5 6 4.3 9 0 9 C-4.3 9 -7.5 6 -7.5 1.4 C-7.5 0.4 -7.3 -0.4 -7 -1.4 Z", WHITE) +
    shade(UNDER, WHITE_SHADE) +
    face("M-4.2 -0.6 C-3.4 -2.4 3.2 -2.6 4.4 -0.8 C5 1.6 2.6 3.2 0.2 3.2 C-2.4 3.2 -4.8 1.6 -4.2 -0.6 Z", YOLK) +
    shade("M-4 0.8 C-2 2.2 2.6 2.2 4.3 0.6 C4 2.4 2.2 3.2 0.2 3.2 C-2 3.2 -3.8 2.4 -4 0.8 Z", YOLK_SHADE),
);
const EGG_LAST = heldArt(
  "egg-last",
  face("M-6.9 3.4 C-5.4 1.6 -3.6 1.8 -2.8 3 C-1.6 1.4 1.4 1.4 2.2 3 C3.4 1.8 5.6 2 6.8 3.6 C6.2 7 3.6 9 0 9 C-3.6 9 -6.2 7 -6.9 3.4 Z", WHITE) +
    face("M-3.6 4.2 C-2 2.8 2 2.8 3.6 4.2 C3.2 6.2 1.6 7 0 7 C-1.6 7 -3.2 6.2 -3.6 4.2 Z", YOLK),
);

const FLAKES = [
  heldArt("egg-flake-a", `<path d="M-3.4 -1 L-0.6 -3 L3 -1.6 L2.4 1.8 L-1.4 2.8 Z" fill="#ffe2c2"/>`),
  heldArt("egg-flake-b", `<path d="M-2.8 -2 L1.4 -2.6 L3 0.6 L-0.4 2.6 L-3 1 Z" fill="#f4cfa6"/>`),
];

const GRAB = 0.4;
const KNOCKS = [0.94, 1.16];
const MEET = 1.46;
const PEELS = [1.66, 1.92, 2.18];
const BITE = 2.72;
const BITE_AGAIN = 3.42;
const GONE = 4.02;

const eggAt = (t: number) =>
  t < KNOCKS[0]! ? EGG : t < KNOCKS[1]! ? EGG_TAPPED : t < PEELS[0]! ? EGG_CRACKED : t < PEELS[1]! ? EGG_OPEN : t < PEELS[2]! ? EGG_CUP : t < BITE ? EGG_BARE : t < BITE_AGAIN ? EGG_BITTEN : EGG_LAST;

export const spa: TRoutines = {
  bucket,
  capybara,
  /**
   * 온천 달걀 먹기. 바구니에서 하나 집어 제 이마에 톡톡 두드려 금을 내고, 두 손으로 껍질을 벗겨 세 입에 먹는다.
   * 찜질방에서 머리에 달걀을 깨는 손짓이라, 작은 화면에서도 무엇을 하는지 바로 보인다
   */
  egg: {
    seconds: 4.9,
    hit: BITE,
    onlook: [{ do: "laugh", from: KNOCKS[0]!, to: KNOCKS[1]! + 1 }],
    stand: { out: 69, front: 7 },
    play(m) {
      const { t } = m;
      const pick = m.hold(0, GRAB + 0.04, 0.34, 0.32);
      const knock = Math.max(...KNOCKS.map(at => m.hold(at - 0.02, at + 0.03, 0.07, 0.1)));
      const up = m.hold(0.72, KNOCKS[1]! + 0.06, 0.2, 0.22);
      const peel = m.hold(MEET, PEELS[2]! + 0.12, 0.2, 0.2);
      // 집어 든 것을 입에 대고 잠깐 멈췄다가 베어 문다.
      const bites = [BITE, BITE_AGAIN, GONE].map(at => m.hold(at - 0.16, at + 0.04, 0.16, 0.16));
      const bite = Math.max(...bites);
      const chewing = Math.max(m.hold(BITE + 0.14, BITE_AGAIN - 0.24, 0.1, 0.1), m.hold(BITE_AGAIN + 0.14, GONE - 0.24, 0.1, 0.1), m.hold(GONE + 0.12, 4.6, 0.1, 0.2));
      const chew = chewing * Math.sin(t * 19);
      const glad = m.hold(GONE + 0.2, 4.6, 0.2, 0.28);

      m.pose({
        crouch: 9 * pick,
        bow: 9 * pick + 2 * peel,
        knees: 0.2 * pick,
        bend: 9 * pick - 1.5 * up,
        lean: 0.035 * pick,
        shift: 5 * pick,
        tilt: 0.05 * pick + 0.07 * up - 0.03 * knock - 0.05 * bite + 0.07 * Math.sin(t * 6) * glad,
        headX: 2.4 * up - 1.6 * knock,
        headY: 1.4 * knock + 1.2 * bite + 0.5 * chew,
        yaw: 0.55 * pick + 0.12 * up + 0.1 * peel,
        pitch: 0.5 * pick - 0.1 * up + 0.42 * peel + 0.12 * bite,
        rise: 2.5 * glad * Math.abs(Math.sin(t * 6)),
        mouth: t < BITE - 0.4 ? 1 : bite > 0.05 ? 0.3 + 1.1 * bite : 1 + 0.45 * chew,
      });

      // 바구니 위로 보이는 달걀 가운데 내 쪽의 것을 집는다.
      const egg = m.spot(m.toy.x - m.side * 12, m.toy.ground - 34);
      const brow = m.body(21, 27);
      const front = m.body(4, 91);
      const lipsAt = (up: number) => ({ x: m.mouth().x + m.side * 2.5, y: m.mouth().y + 6 - up });
      const sip = m.body(7, 78);
      m.hand(
        "near",
        m.path([
          [0, m.hang("near")],
          [GRAB, egg, easeOut],
          [GRAB + 0.06, egg],
          // 손이 팔꿈치 둘레를 바깥으로 돌아 올라와야 팔이 꺾여 보이지 않는다.
          [0.68, m.body(56, 86)],
          [KNOCKS[0]! - 0.09, m.body(31, 22)],
          [KNOCKS[0]!, brow, easeIn],
          [KNOCKS[1]! - 0.1, m.body(27, 24)],
          [KNOCKS[1]!, brow, easeIn],
          [KNOCKS[1]! + 0.06, brow],
          // 얼굴 앞을 가로지르지 않게 옆으로 돌아 내려온다.
          [1.34, m.body(29, 62)],
          [MEET, front],
          [PEELS[2]! + 0.14, front],
          [BITE - 0.26, lipsAt(-8)],
          [BITE - 0.14, lipsAt(-8)],
          [BITE, lipsAt(0), easeIn],
          [BITE + 0.06, lipsAt(0)],
          [BITE + 0.24, sip],
          [BITE_AGAIN - 0.2, sip],
          [BITE_AGAIN, lipsAt(2)],
          [BITE_AGAIN + 0.06, lipsAt(2)],
          [BITE_AGAIN + 0.24, sip],
          [GONE - 0.2, sip],
          [GONE, lipsAt(2)],
          [GONE + 0.06, lipsAt(2)],
          [GONE + 0.24, m.body(14, 53)],
          [4.55, m.body(14, 53)],
          [4.85, m.hang("near")],
        ]),
        { elbow: t > GRAB + 0.06 && t < 4.6 ? track(t, [[GRAB + 0.06, 0.1], [0.82, 1.55], [KNOCKS[1]! + 0.04, 1.55], [MEET - 0.08, 0.42], [BITE - 0.3, 0.42], [BITE, 0.62], [GONE, 0.62], [GONE + 0.2, 0.3]]) : undefined, layer: t >= GRAB && t < 4.7 ? 1 : 0 },
      );

      // 까는 손은 위에서 잡아 옆으로 내리며 껍질을 벗긴다.
      const stroke = track(t, PEELS.flatMap(at => [[at - 0.2, 0], [at, 1, easeOut]] as const));
      const tear = m.body(-1 - 5 * stroke, 75 + 12 * stroke);
      const free = m.body(-14, 53);
      m.hand(
        "far",
        t < PEELS[2]! + 0.1
          ? m.path([[MEET - 0.3, m.hang("far")], [MEET + 0.06, tear], [PEELS[2]! + 0.1, tear]])
          : m.path([[PEELS[2]! + 0.1, tear], [BITE - 0.1, m.body(-10, 84)], [GONE, m.body(-10, 84)], [GONE + 0.24, free], [4.55, free], [4.85, m.hang("far")]]),
        { elbow: t > MEET - 0.2 && t < 4.6 ? track(t, [[GONE, 0.42], [GONE + 0.2, 0.3]]) : undefined, layer: t > MEET - 0.1 && t < 4.7 ? 2 : 0 },
      );

      if (t >= GRAB && t < GONE) m.carry("near", eggAt(t), {
          follow: 0,
          // 먹을수록 윗면이 낮아져서, 손가락 끝으로 밀어 올려 든다.
          y: track(t, [[BITE, 4.5], [BITE + 0.2, 2.5], [BITE_AGAIN, 1], [BITE_AGAIN + 0.2, -2], [GONE, -4]]),
          scale: 1.25 - 0.2 * m.span(GRAB, 0.8), angle: 0.5 * up - 0.12 * peel,
        });
      if (m.passed(GRAB)) m.sound("tap", { loudness: 0.7 });
      for (const at of KNOCKS)
        if (m.passed(at)) {
          m.sound("clack", { step: at === KNOCKS[0] ? 0 : 1 });
          m.haptic("light");
          m.emit("star", m.body(24, 15), { vx: 60, vy: -120, size: 0.42 });
        }
      for (const at of PEELS)
        if (m.passed(at)) {
          m.sound("rustle", { loudness: 0.7 });
          // 벗긴 조각은 까던 손에서 발치로 떨어진다.
          for (const [i, art] of FLAKES.entries()) m.toss("far", art, { x: m.stood.x - m.side * (9 + i * 9) * m.scale, ground: m.stood.ground + 2 + i * 3 }, { arc: 16 + i * 9, seconds: 0.5 + i * 0.07, spin: i ? 7 : -9, scale: 1.5, tail: 0, isEffect: false });
        }
      for (const at of [BITE_AGAIN, GONE]) if (m.passed(at)) m.sound("eat", { loudness: 0.6 });
      for (const at of [BITE, BITE_AGAIN]) if (m.passed(at)) m.emit("crumb", m.body(9, 62), { vx: 30, vy: -40, color: YOLK, size: 0.32 });
      if (m.passed(GONE + 0.3)) m.emit("heart", m.body(30, 22), { vx: 14, vy: -46, size: 0.75 });

      if (chewing > 0.1) m.cheek(2.4 * chewing + 0.8 * chew);
      if (knock > 0.4) m.face("wince");
      else if (t > BITE - 0.3 && bite > 0.05) m.face("bite");
      else if (t > BITE) m.face(glad > 0.5 ? "happy" : "munch");
      m.lens(0.6 * m.hold(0, 4.3, 0.7, 0.6), { x: m.stood.x + m.side * 10 * m.scale, y: m.stood.ground - 122 * m.scale });
    },
  },
};
