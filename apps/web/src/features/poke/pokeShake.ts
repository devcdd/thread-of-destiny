import { haptic } from "@/shared/lib/haptics";
import { nativeApp, supports } from "@/shared/lib/nativeApp";
import { shakeOf } from "./pokeShakeLevel";
import { HAS_NATIVE_BRIDGE } from "@/shared/lib/shell";

/** detail에 찌른 횟수를 담아 window에 보내면 PokeWatcher가 상대가 찌른 것처럼 알린다. 개발 모드에서만 쓴다 */
export const DEV_POKE_EVENT = "tod:dev-poke";

// 이 간격으로 짧은 진동을 촘촘히 이어서 빠바바바박 하고 울리고, 화면도 같은 박자로 좌우를 오간다.
const BEAT_MS = 45;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

// 500번 넘게 찌른 슈퍼 찌르기는 진동을 이 간격으로 더 촘촘히 울려서 가장 세게 느껴지게 한다.
const MAX_VIBRATION_BEAT_MS = 25;

const vibrate = (durationMs: number, maxVibration: boolean) => {
  if (!HAS_NATIVE_BRIDGE) {
    // PC 브라우저에는 진동 장치가 없어서 navigator.vibrate가 아무것도 하지 않는다. 안드로이드에서만 울린다.
    if (maxVibration) {
      navigator.vibrate?.(durationMs);
      return;
    }
    const beats = Math.round(durationMs / BEAT_MS);
    navigator.vibrate?.(Array.from({ length: beats * 2 - 1 }, (_, i) => (i % 2 === 0 ? BEAT_MS - 10 : 10)));
    return;
  }
  const beatMs = maxVibration ? MAX_VIBRATION_BEAT_MS : BEAT_MS;
  const beats = Math.round(durationMs / beatMs);
  for (let beat = 0; beat < beats; beat++) setTimeout(() => haptic("heavy"), beat * beatMs);
};

/** 흔들리는 동안 화면이 고르게 지나갈 자리([x, y] px). 앱이 창을 흔들 때도 이 자리를 그대로 받아 쓴다 */
export const shakeOffsets = (durationMs: number, amp: number): [number, number][] => {
  const beats = Math.max(2, Math.round(durationMs / BEAT_MS));
  return Array.from({ length: beats + 1 }, (_, i): [number, number] => {
    if (i === 0 || i === beats) return [0, 0];
    // 마지막 4분의 1 동안 잦아들어서 뚝 끊기지 않게 멈춘다.
    const fade = Math.min(1, ((beats - i) / beats) * 4);
    const x = (i % 2 === 0 ? 1 : -1) * amp * fade * (0.7 + 0.3 * Math.abs(Math.sin(i * 1.7)));
    const y = amp * 0.35 * fade * Math.sin(i * 2.3);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });
};

const shakeFrames = (durationMs: number, amp: number) => shakeOffsets(durationMs, amp).map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` }));

// 루트 요소를 직접 움직이면 스크롤한 화면에서 fixed 머리와 토스트가 제자리를 잃는다.
// 그래서 화면을 통째로 찍어 그 그림을 흔든다. 새 그림은 살아 있어서 그사이 뜨는 토스트도 함께 흔들린다.
// 이 API가 없는 브라우저(iOS 17 사파리 등)에서는 흔들지 않고 토스트만 띄운다.
// 글을 쓰는 중에 화면을 찍어 흔들면, iOS가 키보드에 맞춰 옮겨 둔 화면 위치를 잃어 화면이 위로 밀린다. 입력 중인 한글도 끊길 수 있다.
const isTyping = () => {
  const element = document.activeElement;
  return (
    element instanceof HTMLElement &&
    (element.isContentEditable ||
      element.matches("textarea, select, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=range], [type=color])"))
  );
};

const shakeScreen = (durationMs: number, amp: number) => {
  if (window.matchMedia(REDUCED_MOTION).matches || !document.startViewTransition || isTyping()) return;
  const transition = document.startViewTransition(() => undefined);
  void transition.ready
    .then(() => {
      document.documentElement.animate(shakeFrames(durationMs, amp), {
        duration: durationMs,
        easing: "linear",
        pseudoElement: "::view-transition-group(root)",
      });
    })
    .catch(() => undefined);
};

/** 상대가 찔렀을 때 찌른 횟수가 많을수록 오래, 크게 화면을 흔들고 진동을 울린다 */
export const shakeForPoke = async (pokes: number) => {
  const { ms: durationMs, amp, maxVibration } = shakeOf(pokes);
  // 웹이 흔들면 앱이 그리는 탭바는 가만히 있어서, 앱이 shake를 알면 창 전체를 앱이 흔든다.
  // 흔들리는 모양과 진동 박자를 같이 보내서 웹만 고쳐도 앱이 따라온다. 이 값을 모르는 예전 앱은 제 모양으로 흔든다.
  if (await supports("shake")) {
    void nativeApp.shake(durationMs, amp, {
      frames: shakeOffsets(durationMs, amp),
      beatMs: maxVibration ? MAX_VIBRATION_BEAT_MS : BEAT_MS,
      intensity: 1,
    });
    return;
  }
  vibrate(durationMs, maxVibration);
  shakeScreen(durationMs, amp);
};
