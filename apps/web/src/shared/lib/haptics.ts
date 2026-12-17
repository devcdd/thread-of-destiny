import { HAS_NATIVE_BRIDGE, notifyNative } from "./shell";

/**
 * iOS 햅틱 종류. success, warning, error는 UINotificationFeedbackGenerator, selection은 UISelectionFeedbackGenerator,
 * 나머지는 같은 이름의 UIImpactFeedbackGenerator 세기로 앱이 울린다.
 */
export type THaptic = "success" | "warning" | "error" | "selection" | "light" | "medium" | "heavy" | "soft" | "rigid";

// 브라우저에는 햅틱이 없어서 진동 API가 있는 안드로이드에서만 비슷한 길이로 흉내 낸다. iOS 사파리는 진동 API가 없다.
const VIBRATION: Record<THaptic, number | number[]> = {
  success: [12, 60, 18],
  warning: [20, 80, 20],
  error: [30, 60, 30, 60, 30],
  selection: 6,
  light: 10,
  medium: 18,
  heavy: 30,
  soft: 8,
  rigid: 14,
};

export const haptic = (kind: THaptic) => {
  if (HAS_NATIVE_BRIDGE) notifyNative({ type: "haptic", kind });
  else navigator.vibrate?.(VIBRATION[kind]);
};
