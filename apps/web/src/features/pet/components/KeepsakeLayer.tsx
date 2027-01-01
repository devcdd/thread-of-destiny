import { useRef } from "react";
import type { TKeepsakes } from "@/features/pet/meet/useKeepsakes";
import { usePress } from "@/features/pet/meet/usePress";
import { useToast } from "@/shared/ui/Toast";
import { LetterIcon } from "./KeepsakeIcons";
import { KeepsakeSheet } from "./KeepsakeSheet";

/** 만나기에서 글을 남기는 시트와, 동네에 들어섰을 때 편지가 와 있다고 알리는 버튼. canNotify는 알림 자리가 비었는지다 */
export const KeepsakeLayer = ({ keepsakes, partnerName, canNotify }: { keepsakes: TKeepsakes; partnerName: string; canNotify: boolean }) => {
  const toast = useToast();
  const hasLeftRef = useRef(false);
  const goToMail = usePress(keepsakes.goToMail);
  const { kind } = keepsakes;
  return (
    <>
      {canNotify && keepsakes.hasMail && (
        <div role="status" className="pointer-events-none absolute inset-x-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-10 flex justify-center lying:top-[max(0.75rem,env(safe-area-inset-top))]">
          <button
            type="button"
            {...goToMail}
            className="game-key pointer-events-auto flex min-h-11 items-center gap-2 rounded-3xl py-1.5 pr-4.5 pl-3 text-left text-[0.9rem] leading-snug font-bold break-keep wrap-break-word motion-safe:animate-[fade-in_180ms_ease-out] [--key:#ffc2d1]"
          >
            <LetterIcon className="size-8 shrink-0" />
            <span className="min-w-0">우체통에 {partnerName}의 편지가 와 있어요</span>
          </button>
        </div>
      )}
      {kind && (
        <KeepsakeSheet
          kind={kind}
          partnerName={partnerName}
          onLeft={() => {
            hasLeftRef.current = true;
          }}
          onClose={() => {
            keepsakes.close();
            if (!hasLeftRef.current) return;
            hasLeftRef.current = false;
            keepsakes.leave(kind);
            if (kind === "letter") toast("편지를 보냈어요");
          }}
        />
      )}
    </>
  );
};
