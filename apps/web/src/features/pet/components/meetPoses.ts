import type { ComponentType } from "react";
import type { TDuo, TEmote } from "@/features/pet/meet/meetStage";
import { CheerIcon, DanceIcon, FiveIcon, HeartEmoteIcon, HopIcon, WaveIcon } from "./MeetIcons";
import { HugIcon, LoveIcon, PatIcon } from "./PetIcons";

interface IPose<T> {
  name: T;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}

/** 가까이 있는 상대와 둘이 하는 것. 만나기 아래 줄의 같이 하기와 사진 찍기의 포즈가 같이 쓴다 */
export const DUO_POSES: readonly IPose<TDuo>[] = [
  { name: "embrace", label: "안아주기", Icon: HugIcon },
  { name: "kiss", label: "뽀뽀", Icon: LoveIcon },
  { name: "stroke", label: "쓰다듬기", Icon: PatIcon },
  { name: "five", label: "하이파이브", Icon: FiveIcon },
];

/** 혼자 하는 것. 만나기 아래 줄의 표현과 사진 찍기의 포즈가 같이 쓴다 */
export const EMOTE_POSES: readonly IPose<TEmote>[] = [
  { name: "wave", label: "인사", Icon: WaveIcon },
  { name: "hop", label: "폴짝", Icon: HopIcon },
  { name: "dance", label: "춤추기", Icon: DanceIcon },
  { name: "love", label: "하트", Icon: HeartEmoteIcon },
  { name: "cheer", label: "신나", Icon: CheerIcon },
];
