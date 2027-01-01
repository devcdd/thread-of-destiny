import { useState, type ReactNode } from "react";
import type { TPetGender } from "@/features/pet/api";
import { usePickPetGenderMutation } from "@/features/pet/mutations";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { DEFAULT_HEIGHTS, statureOf } from "@/features/pet/stature";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx } from "@/shared/ui/ui";
import { Character } from "./Character";

export const GENDER_LABELS: Record<TPetGender, string> = {
  male: "남자",
  female: "여자",
};

/** 고르는 화면의 미리보기. 고르면 서버 petGenderDefaults가 같은 모습을 입힌다 */
const GENDER_CHOICES: { gender: TPetGender; spec: ICharacterSpec }[] = [
  {
    gender: "male",
    spec: {
      hair: ["spiky", "#3a312b"],
      top: ["tee", "#ffffff"],
      bottom: ["shorts", "#7f9ccb"],
    },
  },
  {
    gender: "female",
    spec: {
      hair: ["fringe", "#3a312b"],
      back: ["bob"],
      top: ["tee", "#ffffff"],
      bottom: ["skirt", "#7f9ccb"],
      lashes: true,
    },
  },
];

const SPARKLES = [
  { x: 12, y: 30, size: 1, delay: 0 },
  { x: 88, y: 22, size: 1.2, delay: -0.8 },
  { x: 92, y: 58, size: 0.8, delay: -1.5 },
  { x: 6, y: 62, size: 0.9, delay: -1.9 },
];

/** 상대 캐릭터를 처음 키울 때 무대에 선 두 캐릭터 가운데 하나를 고른다. 한 번 고르면 성별 교환권으로만 바꿀 수 있다 */
export const GenderSetup = ({ partnerName, swapPrice, topBar, onPicked }: { partnerName: string; swapPrice?: number; topBar: ReactNode; onPicked: () => void }) => {
  const toast = useToast();
  const [gender, setGender] = useState<TPetGender>();
  const pickGender = usePickPetGenderMutation();
  const isSaving = pickGender.isPending;
  // 고르면 캐시가 바뀌어 이 화면이 바로 사라져서, mutate의 콜백 대신 끝나기를 기다렸다가 알린다.
  const start = async () => {
    if (!gender) return;
    try {
      await pickGender.mutateAsync(gender);
      haptic("success");
      onPicked();
    } catch (error) {
      toast(error instanceof Error ? error.message : "고르지 못했어요", "error");
    }
  };
  return (
    <section className="cast-stage relative isolate flex min-h-0 flex-1 flex-col overflow-hidden px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] lying:grid lying:grid-cols-[minmax(0,1fr)_17rem] lying:grid-rows-[auto_1fr_auto_auto] lying:gap-x-6 lying:pb-4">
      <span aria-hidden className="cast-floor" />
      <span aria-hidden className="cast-drape left-0" />
      <span aria-hidden className="cast-drape right-0 -scale-x-100" />
      <span aria-hidden className="cast-valance" />
      {/* 방 위의 버튼 줄(Room)과 같은 자리, 같은 폭에 둬서 '나'로 옮겨도 버튼이 움직이거나 이름이 잘리지 않게 한다. */}
      <div className="@container -mx-2 flex items-center justify-between lying:col-span-2">{topBar}</div>
      <div className="mt-[clamp(0.75rem,10dvh-2rem,6rem)] px-6 text-center text-[#fff3dc] lying:col-start-2 lying:row-start-2 lying:mt-0 lying:self-center lying:px-0 [text-shadow:0_2px_4px_rgb(40_12_36/0.6)]">
        <h2 className="text-[1.35rem] font-bold break-keep">{josa(partnerName, "이", "")} 캐릭터를 키워 보세요</h2>
        <p className="mt-1.5 text-[0.9rem] text-balance break-keep opacity-90">
          나는 {josa(partnerName, "을", "를")} 키우고, {josa(partnerName, "은", "는")} 나를 키워요
        </p>
      </div>
      <div role="radiogroup" aria-label="캐릭터 성별" className="flex min-h-64 flex-1 items-end justify-center pb-3 lying:col-start-1 lying:row-span-3 lying:row-start-2 lying:pb-0">
        {GENDER_CHOICES.map(choice => {
          const isPicked = gender === choice.gender;
          return (
            <button
              key={choice.gender}
              type="button"
              role="radio"
              aria-checked={isPicked}
              onClick={() => {
                haptic("selection");
                setGender(choice.gender);
              }}
              data-dim={(gender && !isPicked) || undefined}
              className="cast-spot relative flex h-full max-w-52 min-w-0 flex-1 flex-col items-center justify-end"
            >
              <span aria-hidden className="cast-beam" />
              <span className={cx("relative z-1 -mb-8 origin-bottom", isPicked && "motion-safe:animate-[cast-hop_620ms_ease-out]")}>
                <Character
                  spec={choice.spec}
                  label={`${GENDER_LABELS[choice.gender]} 캐릭터`}
                  size={Math.round(176 * statureOf(DEFAULT_HEIGHTS[choice.gender]))}
                  className="origin-bottom motion-safe:animate-[character-bob_2.6s_ease-in-out_infinite]"
                  style={{ animationDelay: choice.gender === "male" ? "0s" : "-1.2s" }}
                />
              </span>
              <Pedestal isLit={isPicked} />
              <span className="absolute bottom-2.5 text-[1.05rem] font-bold text-[#5a3527]">{GENDER_LABELS[choice.gender]}</span>
              {isPicked &&
                SPARKLES.map(({ x, y, size, delay }) => (
                  <span key={x} aria-hidden className="gift-sparkle absolute z-2" style={{ left: `${x}%`, top: `${y + 18}%`, width: `${size}rem`, animationDelay: `${delay}s` }} />
                ))}
            </button>
          );
        })}
      </div>
      <p className="mb-4 text-center lying:col-start-2 text-[0.8rem] break-keep text-[#fff3dc] [text-shadow:0_1px_3px_rgb(60_24_16/0.8)]">
        <span className="block">나중에 상점에서 {swapPrice ? `실타래 ${swapPrice.toLocaleString("ko-KR")}개로 ` : ""}바꿀 수 있어요.</span>
        <span className="block">바꾸면 옷과 머리가 기본 모습으로 돌아가요.</span>
      </p>
      <Button variant="primary" disabled={!gender || isSaving} onClick={() => void start()} className="h-12 w-full lying:col-start-2">
        {isSaving ? "준비하는 중" : gender ? `${GENDER_LABELS[gender]}로 키우기` : "성별을 골라 주세요"}
      </Button>
    </section>
  );
};

/** 캐릭터가 올라선 둥근 단상. 고르면 윗면과 테두리에 불이 들어온다 */
const Pedestal = ({ isLit }: { isLit: boolean }) => (
  <svg aria-hidden viewBox="0 0 150 72" className="relative w-[90%] overflow-visible drop-shadow-[0_6px_6px_rgb(40_16_20/0.5)]">
    <defs>
      <linearGradient id="cast-side" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#c98f5f" />
        <stop offset="0.3" stopColor="#f6dcb2" />
        <stop offset="0.62" stopColor="#fff1d6" />
        <stop offset="1" stopColor="#b97b4f" />
      </linearGradient>
      <radialGradient id="cast-top" cx="0.55" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#fffaf0" />
        <stop offset="1" stopColor="#f0cf9f" />
      </radialGradient>
      <radialGradient id="cast-top-lit" cx="0.55" cy="0.35" r="0.75">
        <stop offset="0" stopColor="#fffdf2" />
        <stop offset="0.5" stopColor="#ffe9a4" />
        <stop offset="1" stopColor="#ffc65a" />
      </radialGradient>
    </defs>
    <path d="M2 54 C2 64 34 71 75 71 S148 64 148 54 V60 C148 68 116 72 75 72 S2 68 2 60 Z" fill="#8a5434" />
    <path d="M4 20 L2 54 C2 64 34 71 75 71 S148 64 148 54 L146 20 Z" fill="url(#cast-side)" />
    <path d="M2.4 50 C6 60 36 66 75 66 S144 60 147.600 50" fill="none" stroke={isLit ? "#ffb347" : "#e2a765"} strokeWidth="3.4" />
    <ellipse cx="75" cy="20" rx="71" ry="17" fill={isLit ? "url(#cast-top-lit)" : "url(#cast-top)"} />
    <ellipse cx="75" cy="20" rx="70" ry="16" fill="none" stroke={isLit ? "#ff9d3c" : "#d9a369"} strokeWidth="2.6" />
    <ellipse cx="75" cy="21" rx="42" ry="8" fill="#5a2c1c" opacity="0.22" />
  </svg>
);
