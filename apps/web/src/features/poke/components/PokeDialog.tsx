import { useState, useSyncExternalStore } from "react";
import { josa } from "@/shared/lib/josa";
import { addPoke, getPendingPokes, subscribePokes } from "@/features/poke/pokeQueue";
import { useSuperPoke } from "@/features/poke/queries";
import { POKE_STYLE_OPTIONS, usePokeStyle } from "@/shared/lib/settings";
import { PokePad } from "./PokePad";
import { SuperPokeDialog } from "./SuperPokeDialog";
import { Button, Modal, Segmented } from "@/shared/ui/ui";

// 한 번 꾹 눌러 찌를 수 있는 최대 횟수. 서버가 한 번에 받는 수(pokesPerRequestMax)와 같아서 꾹 한 번이 묶음 하나로 간다.
const HOLD_MAX_POKES = 200;

/** 머리줄 콕 찌르기 버튼이 여는 팝업. 큰 버튼을 누를 때마다 한 번, 꾹 누르면 점점 빠르게 찌른다. 아래에서 슈퍼 찌르기로 넘어간다 */
export const PokeDialog = ({ partnerName, isQuiet, onClose }: { partnerName: string; isQuiet: boolean; onClose: () => void }) => {
  const pending = useSyncExternalStore(subscribePokes, getPendingPokes);
  const [style, setStyle] = usePokeStyle();
  const [isSuper, setIsSuper] = useState(false);
  const superPokesLeft = useSuperPoke().data?.left;

  if (isSuper) return <SuperPokeDialog partnerName={partnerName} isQuiet={isQuiet} onClose={onClose} />;

  return (
    <Modal label={`${partnerName} 콕 찌르기`} title={`${josa(partnerName, "을", "를")} 콕 찔러 볼까요?`} onClose={onClose}>
      <div className="flex flex-col items-center gap-3 pb-1">
        <PokePad label={`${partnerName} 콕 찌르기`} style={style} holdMax={HOLD_MAX_POKES} onPoke={addPoke} />
        <p className="h-6 text-[0.95rem] font-semibold text-thread tabular-nums" aria-live="polite">
          {pending > 0 ? `${pending}번 모으는 중` : ""}
        </p>
        <p className="text-center text-[0.85rem] break-keep text-muted">
          꾹 누르고 있으면 연달아 찔러요.
          {isQuiet && (
            <>
              <br />
              살금살금 모드라 알림은 가지 않아요.
            </>
          )}
        </p>
        {/* Segmented는 다른 화면에 맞춰 왼쪽에 붙어서, 가운데 정렬한 팝업에서는 한 번 감싸 가운데로 둔다. */}
        <div className="flex w-full justify-center">
          <Segmented options={POKE_STYLE_OPTIONS} value={style} onChange={setStyle} />
        </div>
        <Button variant="line" className="mt-1 w-full" onClick={() => setIsSuper(true)}>
          슈퍼 찌르기 ({superPokesLeft === 0 ? "오늘은 다 썼어요" : "하루 1회"})
        </Button>
      </div>
    </Modal>
  );
};
