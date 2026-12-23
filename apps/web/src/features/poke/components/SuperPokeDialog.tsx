import { useState } from "react";
import { josa } from "@/shared/lib/josa";
import { errorText } from "@/shared/lib/errorText";
import { usePokeStyle } from "@/shared/lib/settings";
import { SuperPokeResetBuyModal } from "@/features/gifts/components/PassShop";
import { useGifts } from "@/features/gifts/queries";
import { useSuperPoke } from "@/features/poke/queries";
import { useSendSuperPokeMutation } from "@/features/poke/mutations";
import { SUPER_POKE_MAX, superPokeAmount } from "@/features/poke/superPoke";
import { PokePad } from "./PokePad";
import { LoadState } from "@/shared/ui/LoadState";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";

const tierHint = (count: number) => {
  if (count >= SUPER_POKE_MAX) return "가득 찼어요! 5초 동안 엄청 흔들려요";
  if (count >= 500) return "진동이 가장 세게 울려요";
  return "500번부터 진동이 가장 세게, 1000번이면 5초 동안 흔들려요";
};

/**
 * 하루 한 번 최대 1000번을 모아 한꺼번에 찌르는 팝업. 아래 버튼을 눌러야 가고, 상대가 앱을 꺼 두었으면 다음에 열 때 알린다(SuperPokeWatcher).
 * 오늘 것을 다 썼으면 실타래로 초기화권을 사서 한 번 더 할 수 있다
 */
export const SuperPokeDialog = ({ partnerName, isQuiet, onClose }: { partnerName: string; isQuiet: boolean; onClose: () => void }) => {
  const toast = useToast();
  const [style] = usePokeStyle();
  const [count, setCount] = useState(0);
  const superPokeQuery = useSuperPoke();
  const superPoke = superPokeQuery.data;
  const points = useGifts().data?.points;
  const send = useSendSuperPokeMutation();
  const [isBuyingReset, setIsBuyingReset] = useState(false);
  const left = superPoke?.left ?? 0;
  const resetPrice = superPoke?.resetPrice ?? 0;
  const isUsedUp = superPoke !== undefined && left === 0;

  const submit = () =>
    send.mutate(count, {
      onSuccess: () => {
        const did = `${josa(partnerName, "을", "를")} 슈퍼 찌르기로 ${count.toLocaleString("ko-KR")}번 찔렀어요`;
        toast(isQuiet ? `${did}. 살금살금 모드라 알림은 보내지 않았어요` : did, "heavy");
        onClose();
      },
      onError: error => toast(errorText(error), "error"),
    });

  return (
    // 꾹 눌러 모은 횟수는 보내기 전에 닫으면 사라져서, 모으는 중에는 바깥을 눌러도 닫히지 않고 닫기는 버릴지 묻는다.
    <Modal label={`${partnerName} 슈퍼 찌르기`} title={`${josa(partnerName, "을", "를")} 슈퍼 찔러 볼까요?`} onClose={onClose} isDirty={count > 0}>
      <div className="flex flex-col items-center gap-3 pb-1">
        <PokePad
          label={`${partnerName} 슈퍼 찌르기`}
          style={style}
          holdMax={Math.max(1, SUPER_POKE_MAX - count)}
          holdAmountOf={superPokeAmount}
          disabled={isUsedUp || count >= SUPER_POKE_MAX}
          onPoke={amount => setCount(value => Math.min(SUPER_POKE_MAX, value + amount))}
        />
        <p className="text-[1.6rem] leading-none font-bold text-thread tabular-nums" aria-live="polite">
          {count.toLocaleString("ko-KR")}
          <span className="text-[0.95rem] font-semibold text-muted"> / {SUPER_POKE_MAX.toLocaleString("ko-KR")}</span>
        </p>
        <p className="text-center text-[0.85rem] break-keep text-muted">
          {isUsedUp ? "오늘 슈퍼 찌르기를 다 썼어요." : tierHint(count)}
          <br />
          {isUsedUp
            ? `초기화권을 사면 오늘 한 번 더 할 수 있어요. 지금 실타래 ${(points ?? 0).toLocaleString("ko-KR")}개가 있어요.`
            : `모은 뒤 아래 슈퍼 찌르기를 눌러야 전해져요. ${isQuiet ? "살금살금 모드라 알림은 가지 않아요." : "앱을 꺼 두었어도 다음에 열면 알려 줘요."}`}
        </p>
        {/* 오늘 남은 수를 못 받으면 보내기가 막혀 있어서 이유와 다시 시도를 보여 준다. */}
        {superPokeQuery.isError && !superPoke && <LoadState query={superPokeQuery} className="py-1" />}
        {isUsedUp ? (
          <Button variant="primary" size="lg" className="w-full" onClick={() => setIsBuyingReset(true)}>
            초기화권 사기 (실타래 {resetPrice})
          </Button>
        ) : (
          <div className="flex w-full gap-2">
            <Button variant="line" size="lg" disabled={count === 0 || send.isPending} onClick={() => setCount(0)}>
              다시 세기
            </Button>
            <Button variant="primary" size="lg" className="flex-1" disabled={count === 0 || send.isPending || !superPoke} onClick={submit}>
              {count > 0 ? `${count.toLocaleString("ko-KR")}번 슈퍼 찌르기` : "슈퍼 찌르기"}
            </Button>
          </div>
        )}
      </div>
      {isBuyingReset && <SuperPokeResetBuyModal onClose={() => setIsBuyingReset(false)} onLeave={onClose} />}
    </Modal>
  );
};
