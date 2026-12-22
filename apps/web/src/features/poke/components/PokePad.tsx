import { useEffect, useRef, useState, type PointerEvent } from "react";
import { haptic } from "@/shared/lib/haptics";
import type { TPokeStyle } from "@/shared/lib/settings";
import { useHoldRepeat } from "@/shared/hooks/useHoldRepeat";
import { usePet } from "@/features/pet/queries";
import { sanitizeCharacter, withGender } from "@/features/pet/components/Character";
import { PokeArt } from "./PokeArt";

// 짧게 탭해도 손이 끝까지 찔러 들어가는 게 보이도록 뗀 뒤에도 이만큼 눌린 채로 둔다. PokeArt의 JAB_IN과 맞춘다.
const PRESS_MS = 220;

/**
 * 찌르기 팝업의 큰 버튼. 누를 때마다 onPoke를 한 번 부르고, 꾹 누르면 점점 빠르게 되풀이한다.
 * holdMax는 한 번 꾹 눌러 찌를 수 있는 최대 횟수다. holdAmountOf를 주면 꾹 누르는 동안 한 번에 여럿씩 세고, onPoke가 그 수를 받는다
 */
export const PokePad = ({
  label,
  style,
  holdMax,
  holdAmountOf,
  disabled = false,
  onPoke,
}: {
  label: string;
  style: TPokeStyle;
  holdMax: number;
  holdAmountOf?: (step: number) => number;
  disabled?: boolean;
  onPoke: (amount: number) => void;
}) => {
  // 성별을 골라 키우기 시작한 상대 캐릭터가 있으면 볼 콕에서 그 얼굴을 찌른다.
  const pet = usePet().data;
  const face = pet?.gender ? withGender(sanitizeCharacter(pet.character), pet.gender) : undefined;
  const [bump, setBump] = useState(0);
  const [hit, setHit] = useState(0);
  const [isPressed, setIsPressed] = useState(false);
  // 꾹 눌러 연달아 찌르는 중인지. 그동안 그림 전체가 바들바들 떨린다.
  const [isRepeating, setIsRepeating] = useState(false);
  const isHoldingRef = useRef(false);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(releaseTimerRef.current), []);

  const releaseSoon = () => {
    clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = setTimeout(() => {
      if (!isHoldingRef.current) setIsPressed(false);
    }, PRESS_MS);
  };
  const poke = (amount: number) => {
    haptic("medium");
    setHit(value => value + 1);
    onPoke(amount);
    setBump(value => value + 1);
    setIsPressed(true);
    releaseSoon();
  };
  // 누르는 순간 이미 한 번 찔렀으니 꾹 누르기는 두 번째부터 센다. 0부터 세면 한 번 더 간다.
  const hold = useHoldRepeat(
    amount => {
      setIsRepeating(true);
      poke(amount);
    },
    1,
    holdMax,
    holdAmountOf,
  );
  const letGo = (handler: () => void) => () => {
    handler();
    isHoldingRef.current = false;
    setIsRepeating(false);
    releaseSoon();
  };

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      {...hold.handlers}
      // 누르는 순간 바로 한 번 찌른다. 찔린 그림이 닿을 때마다 새로 그려져서 뗄 때 click이 오지 않아 연타가 빠졌다.
      onPointerDown={(event: PointerEvent) => {
        hold.handlers.onPointerDown(event);
        if (event.button !== 0) return;
        isHoldingRef.current = true;
        poke(1);
      }}
      onPointerUp={letGo(hold.handlers.onPointerUp)}
      onPointerLeave={letGo(hold.handlers.onPointerLeave)}
      onPointerCancel={letGo(hold.handlers.onPointerCancel)}
      // 손가락이나 마우스는 pointerdown에서 이미 찔렀다. 키보드(Enter, Space)로 누를 때만 detail이 0이다.
      onClick={event => {
        hold.consumeClick();
        if (event.detail === 0) poke(1);
      }}
      // touch-manipulation이면 꾹 누른 손가락이 조금만 움직여도 브라우저가 스크롤로 보고 pointercancel을 보내 찌르기가 끊긴다.
      className="relative size-56 touch-none select-none [-webkit-touch-callout:none] focus-visible:outline-none disabled:opacity-50"
    >
      <PokeArt style={style} isPressed={isPressed} isRepeating={isRepeating} hit={hit} bump={bump} face={face} />
    </button>
  );
};
