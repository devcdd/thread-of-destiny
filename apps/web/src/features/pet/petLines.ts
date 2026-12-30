import { useEffect, useState } from "react";
import type { IPet } from "@/features/pet/api";
import { WANTS_CARE } from "@/features/pet/careRules";
import { bottomedGaugeOf, type IMoodInfo } from "@/features/pet/mood";

/** 가장 모자란 게이지로 평소 한마디를 고른다. 주인이 고른 기분이 있으면 그 기분의 말을 한다 */
export const idleLineOf = (stats: IPet["stats"], mood?: IMoodInfo) => {
  if (mood) return mood.line;
  const bottomed = bottomedGaugeOf(stats);
  if (bottomed) return bottomed.line;
  const lowest = Math.min(stats.fullness, stats.energy, stats.happiness);
  if (lowest >= WANTS_CARE) return "오늘도 좋은 하루!";
  if (lowest === stats.fullness) return "배고파…";
  if (lowest === stats.energy) return "졸려…";
  return "심심해…";
};

// 말풍선이 모자를 가려서, 돌보기 반응이 아닌 평소 말은 잠깐만 보여 준다.
export const AMBIENT_BUBBLE_MS = 3000;

/** text를 처음 받았을 때와 바뀔 때마다 AMBIENT_BUBBLE_MS 동안만 돌려준다. replay를 부르면 다시 보여 준다 */
export const useBriefly = (text: string) => {
  const [visible, setVisible] = useState<string>();
  const [replays, setReplays] = useState(0);
  useEffect(() => {
    setVisible(text);
    const timer = setTimeout(() => setVisible(undefined), AMBIENT_BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [text, replays]);
  return [visible, () => setReplays(count => count + 1)] as const;
};
