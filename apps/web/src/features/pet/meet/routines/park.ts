import { heldArt } from "@/features/pet/heldProp";
import { cheerArm } from "@/features/pet/routine";
import { clamp, easeIn, easeOut, track } from "@/features/pet/timing";
import { flowers } from "./blooms";
import { kickBall } from "./ball";
import type { TRoutines } from "./types";

const STONE = heldArt(
  "stone",
  `<g transform="scale(1.35)"><path d="M-4.6 0.6 C-4.8 -2 -2.4 -3.6 0.3 -3.5 C3 -3.4 4.9 -1.7 4.7 0.5 C4.5 2.6 2.4 3.4 -0.2 3.4 C-2.8 3.4 -4.4 2.6 -4.6 0.6 Z" fill="#aeb2b8"/>
   <path d="M-4.5 1 C-2.6 2 2.4 2 4.6 0.9 C4.2 2.7 2.3 3.4 -0.2 3.4 C-2.7 3.4 -4.2 2.7 -4.5 1 Z" fill="#8a8ea0" stroke="none"/>
   <path d="M-2.4 -1.6 C-1.6 -2.4 -0.4 -2.7 0.7 -2.6" fill="none" stroke="#eceef0" stroke-width="0.7"/></g>`,
);

const GRAB = 0.38;
const LOOK_UP = 0.62;
const BACK = 0.98;
const RELEASE = 1.14;
/** 몸 바로 옆에 떨어지면 던진 것이 아니라 떨군 것으로 보인다 */
const NEAREST = 96;

export const park: TRoutines = {
  ball: kickBall,
  flowers,
  /**
   * 연못에 돌 던지기. 무릎을 굽혀 돌을 줍고, 일어서며 물을 보고, 뒷발에 무게를 실어 팔을 뒤로 뺐다가 앞발을 디디며 던진다.
   * 던지고 나면 팔이 끝까지 내려오고, 눈으로 돌을 좇다가 퐁당 떨어지면 좋아한다
   */
  pond: {
    // 연못 뒤의 벤치보다 앞이다.
    behind: 92,
    seconds: 2.75,
    hit: RELEASE,
    onlook: [{ do: "clap", from: RELEASE + 0.75 }],
    effect: "landing",
    roll(from, toy, random) {
      const ahead = from.x <= toy.x ? 1 : -1;
      // 물의 가장자리에는 떨어지지 않는다.
      const far = ahead * (toy.x + ahead * 130 - from.x);
      const near = Math.max(NEAREST, ahead * (toy.x - ahead * 130 - from.x));
      return Math.round(clamp(from.x + ahead * (near + (Math.max(near, far) - near) * random()) - toy.x, -130, 130));
    },
    target: (value, toy) => ({ x: toy.x + value, ground: toy.ground + ((value * 7) % 30) }),
    play(m) {
      const { t, target } = m;
      const away = Math.hypot(target.x - m.stood.x, target.ground - m.stood.ground);
      const flight = clamp(0.5 + away / 1100, 0.56, 0.84);
      const splash = RELEASE + flight;

      const down = m.hold(0, GRAB + 0.03, 0.32, 0.3);
      const back = track(t, [[LOOK_UP, 0], [BACK, 1], [BACK + 0.03, 1], [RELEASE, 0, easeIn]]);
      const through = track(t, [[BACK + 0.04, 0], [RELEASE + 0.07, 1, easeOut], [RELEASE + 0.3, 0.8], [splash + 0.1, 0]]);
      const joy = m.hold(splash + 0.06, 2.35, 0.14, 0.3);
      // 돌이 떠 있는 동안 두 주먹을 어깨 앞에 쥐고 기다리다가 퐁당 떨어지면 번쩍 든다.
      const cheer = track(t, [[RELEASE + 0.3, 0], [splash - 0.08, 0.45], [splash + 0.04, 0.45], [splash + 0.26, 1, easeOut], [2.32, 1], [2.5, 0.45], [2.7, 0]]);
      const hop = joy * Math.abs(Math.sin((t - splash) * 8.5));

      m.pose(
        {
          crouch: 38 * down + 5 * back + 7 * through,
          bow: 22 * down + 5 * through,
          knees: 0.6 * down + 0.5 * through,
          bend: 5 * down - 7 * back + 9 * through,
          lean: -0.06 * back + 0.07 * through,
          shift: 4 * down - 7 * back + 8 * through,
          tilt: 0.05 * down - 0.05 * back + 0.05 * through,
          headX: -2 * back + 2 * through,
          rise: 4 * hop,
          stretch: 0.03 * back - 0.03 * through + 0.03 * hop,
          // 물 쪽으로 비스듬히 섰다가, 어깨를 뒤로 뺐다 앞으로 틀며 던진다.
          turn: 0.5 * m.hold(0.06, splash, 0.3, 0.34),
          twist: -0.34 * back + 0.34 * through,
        },
        t > BACK && t < RELEASE + 0.1 ? 8 : 5,
      );

      const ground = m.floor(27, 4);
      if (t < GRAB + 0.1) m.look({ x: m.stood.x + m.side * 60 * m.scale, y: m.stood.ground }, down);
      else if (t < RELEASE) m.look({ x: target.x, y: target.ground }, m.span(GRAB, LOOK_UP));
      else m.look(m.flying ?? { x: target.x, y: target.ground }, 1 - m.span(splash + 0.35, splash + 0.75));

      if (t < BACK) {
        // 집은 돌을 가슴 앞으로 가져와 보고, 팔꿈치를 옆으로 들며 머리 뒤로 뺀다.
        const wound = t > LOOK_UP + 0.1;
        m.hand("near", m.path([[0, m.hang("near")], [GRAB, ground], [GRAB + 0.06, ground], [LOOK_UP, m.body(15, 88)], [LOOK_UP + 0.14, m.body(33, 56)], [BACK, m.body(7, 20)]]), { hz: 8, elbow: wound ? 1.45 : undefined, layer: t > LOOK_UP + 0.2 ? -1 : 0 });
      } else if (t < RELEASE + 0.34) {
        m.arm(
          "near",
          {
            raise: track(t, [[BACK, 1.6], [BACK + 0.09, 2.5], [RELEASE, 2.1], [RELEASE + 0.16, 0.75, easeOut], [RELEASE + 0.34, 0.45]]),
            fold: track(t, [[BACK, 1.9], [BACK + 0.05, 1.7], [RELEASE - 0.02, 0.15], [RELEASE + 0.12, 0], [RELEASE + 0.34, -0.25]]),
          },
          { hz: 14, layer: t < RELEASE - 0.01 ? -1 : 0 },
        );
      } else m.arm("near", cheerArm(cheer, hop), { hz: 9 });

      if (t < LOOK_UP) m.hand("far", m.path([[0, m.hang("far")], [GRAB, m.body(-21, 142)], [LOOK_UP, m.hang("far")]]));
      else if (t < RELEASE + 0.34) {
        // 반대쪽 팔은 뺄 때 벌려서 균형을 잡고, 던질 때 몸으로 당긴다.
        m.arm("far", { raise: track(t, [[LOOK_UP, 0], [BACK, 1.15], [RELEASE + 0.1, 0.35], [RELEASE + 0.34, 0.2]]), fold: track(t, [[LOOK_UP, 0], [BACK, -0.35], [RELEASE + 0.1, 0.9], [RELEASE + 0.34, 0.3]]) });
      } else m.arm("far", cheerArm(cheer, hop), { hz: 9 });

      m.step("near", { x: track(t, [[LOOK_UP + 0.1, 0], [BACK, 2], [BACK + 0.1, 11], [2.3, 11], [2.6, 0]]), y: 9 * m.hold(LOOK_UP + 0.1, BACK - 0.02, 0.24, 0.1) + 4 * m.hold(2.34, 2.5, 0.1, 0.12) });
      m.step("far", { x: 3 * through, y: 5 * through });

      if (t >= GRAB && t < RELEASE) m.carry("near", STONE, { grip: "pinch", y: 3, x: 0.5, angle: 0.3 });
      if (m.passed(GRAB)) m.sound("tap", { loudness: 0.7 });
      if (m.passed(BACK + 0.04)) m.sound("whisk");
      if (m.passed(BACK + 0.1)) m.emit("dust", m.floor(20, 2), { vx: 20, vy: -14, size: 0.5 });
      if (m.passed(RELEASE)) m.toss("near", STONE, target, { arc: 40 + away * 0.16, seconds: flight, spin: 9, scale: 1.35 });
      if (m.passed(splash + 0.1)) m.emit("note", m.body(34, 10), { vx: 16, vy: -40, size: 0.8 });

      m.face(t > GRAB + 0.1 && t < RELEASE + 0.05 ? "focus" : joy > 0.3 ? "happy" : undefined);
      // 물을 볼 때부터 떨어질 자리 쪽을 비춘다. 멀리 던질 때는 다가가지 않아야 퐁당 떨어지는 데까지 한 화면에 들어온다.
      const watching = m.hold(LOOK_UP, splash + 0.35, 0.5, 0.4);
      m.lens(0.32 * clamp(1 - (away - 120) / 170, 0, 1) * m.hold(0.1, 2.2, 0.6, 0.5), { x: m.stood.x + (target.x - m.stood.x) * 0.52, y: m.stood.ground - 130 * m.scale }, 0.85 * watching);
    },
  },
};
