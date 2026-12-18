import { useState } from "react";
import { josa } from "@/shared/lib/josa";
import { usePokeStyle } from "@/shared/lib/settings";
import { useGifts } from "@/features/gifts/queries";
import { useSuperPoke } from "@/features/poke/queries";
import { useBuySuperPokeResetMutation, useSendSuperPokeMutation } from "@/features/poke/mutations";
import { SUPER_POKE_MAX } from "@/features/poke/superPoke";
import { PokePad } from "./PokePad";
import { useToast } from "@/shared/ui/Toast";
import { Button, Modal } from "@/shared/ui/ui";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const tierHint = (count: number) => {
  if (count >= SUPER_POKE_MAX) return "가득 찼어요! 5초 동안 엄청 흔들려요";
  if (count >= 500) return "진동이 가장 세게 울려요";
  return "500번부터 진동이 가장 세게, 1000번이면 5초 동안 흔들려요";
};

/**
 * 하루 한 번 최대 1000번을 모아 한꺼번에 찌르는 팝업. 보내기를 눌러야 가고, 상대가 앱을 꺼 두었으면 다음에 열 때 흔들린다(SuperPokeWatcher).
 * 오늘 것을 다 썼으면 실타래로 초기화권을 사서 한 번 더 할 수 있다
 */
export const SuperPokeDialog = ({ partnerName, isQuiet, onClose }: { partnerName: string; isQuiet: boolean; onClose: () => void }) => {
  const toast = useToast();
  const [style] = usePokeStyle();
  const [count, setCount] = useState(0);
  const superPoke = useSuperPoke().data;
  const points = useGifts().data?.points;
  const send = useSendSuperPokeMutation();
  const buyReset = useBuySuperPokeResetMutation();
  const left = superPoke?.left ?? 0;
  const resetPrice = superPoke?.resetPrice ?? 0;
  const isUsedUp = superPoke !== undefined && left === 0;

  const submit = () =>
    send.mutate(count, {
      onSuccess: () => {
        const did = `${josa(partnerName, "을", "를")} 슈퍼 찌르기로 ${count}번 찔렀어요`;
        toast(isQuiet ? `${did}. 살금살금 모드라 알림은 가지 않지만 앱을 열면 흔들려요` : did, "heavy");
        onClose();
      },
      onError: error => toast(errorText(error), "error"),
    });

  const buy = () =>
    buyReset.mutate(undefined, {
      onSuccess: () => toast("초기화권을 써서 오늘 슈퍼 찌르기를 한 번 더 할 수 있어요", "success"),
      onError: error => toast(errorText(error), "error"),
    });

  return (
    <Modal label={`${partnerName} 슈퍼 찌르기`} title={`${josa(partnerName, "을", "를")} 슈퍼 찔러 볼까요?`} onClose={onClose}>
      <div className="flex flex-col items-center gap-3 pb-1">
        <PokePad
          label={`${partnerName} 슈퍼 찌르기`}
          style={style}
          holdMax={Math.max(1, SUPER_POKE_MAX - count)}
          disabled={isUsedUp || count >= SUPER_POKE_MAX}
          onPoke={() => setCount(value => Math.min(SUPER_POKE_MAX, value + 1))}
        />
        <p className="text-[1.6rem] leading-none font-bold text-thread tabular-nums" aria-live="polite">
          {count.toLocaleString("ko-KR")}
          <span className="text-[0.95rem] font-semibold text-muted"> / {SUPER_POKE_MAX.toLocaleString("ko-KR")}</span>
        </p>
        <p className="text-center text-[0.85rem] break-keep text-muted">
          {isUsedUp ? "오늘 슈퍼 찌르기를 다 썼어요." : tierHint(count)}
          <br />
          {isUsedUp
            ? `초기화권을 사면 오늘 한 번 더 할 수 있어요. 지금 실타래 ${points ?? 0}개가 있어요.`
            : "모은 만큼 보내기를 눌러야 전해져요. 앱을 꺼 두었어도 다음에 열면 흔들려요."}
        </p>
        {isUsedUp ? (
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            disabled={buyReset.isPending || points === undefined || points < resetPrice}
            onClick={buy}
          >
            초기화권 사기 (실타래 {resetPrice})
          </Button>
        ) : (
          <div className="flex w-full gap-2">
            <Button variant="line" size="lg" disabled={count === 0 || send.isPending} onClick={() => setCount(0)}>
              다시 세기
            </Button>
            <Button variant="primary" size="lg" className="flex-1" disabled={count === 0 || send.isPending || !superPoke} onClick={submit}>
              {count > 0 ? `${count}번 슈퍼 찌르기` : "슈퍼 찌르기"}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
};
