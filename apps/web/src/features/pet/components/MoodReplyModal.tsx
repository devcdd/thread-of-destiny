import type { TPetMoodReply } from "@/features/pet/api";
import { cropOf, MOOD_VIEW } from "@/features/pet/crops";
import { MOOD_REPLIES, type IMoodInfo } from "@/features/pet/mood";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { josa } from "@/shared/lib/josa";
import { Button, CheckIcon, Modal } from "@/shared/ui/ui";
import { Character } from "./Character";

/** 상대가 고른 상태에 답하는 창. 이미 보낸 답은 다시 누를 수 없다 */
export const MoodReplyModal = ({
  character,
  info,
  ago,
  sent,
  partnerName,
  isQuiet,
  isSending,
  onReply,
  onClose,
}: {
  character: ICharacterSpec;
  info: IMoodInfo;
  /** 상태를 고른 때. "방금"이나 "3시간 전" */
  ago: string;
  sent: TPetMoodReply[];
  partnerName: string;
  /** 살금살금 모드라 알림이 가지 않는다 */
  isQuiet: boolean;
  isSending: boolean;
  onReply: (reply: TPetMoodReply) => void;
  onClose: () => void;
}) => (
  <Modal label="상태에 답하기" title={`${partnerName}의 지금 상태는 ${info.label}`} onClose={onClose} dismissible={!isSending}>
    <div className="flex items-center gap-3">
      <Character spec={{ ...character, ...info.face }} label={`${info.label} 표정`} size={96} plain crop={cropOf(MOOD_VIEW)} />
      <div className="min-w-0 flex-1 break-keep">
        <p className="font-bold">{info.line}</p>
        <p className="mt-0.5 text-[0.85rem] text-muted">{ago === "방금" ? ago : `${ago}에`} 골랐어요</p>
      </div>
    </div>
    <div className="mt-4 flex flex-col gap-2 lying:mt-3 lying:flex-row lying:*:flex-1 lying:*:px-2">
      {MOOD_REPLIES.map(({ reply, label }) => {
        const isSent = sent.includes(reply);
        return (
          <Button key={reply} variant={reply === "hug" && !isSent ? "primary" : "line"} size="lg" onClick={() => onReply(reply)} disabled={isSent || isSending} className="w-full">
            {isSent && <CheckIcon />}
            {isSent ? `${label} 보냄` : label}
          </Button>
        );
      })}
    </div>
    <p className="mt-3 text-center text-[0.8rem] break-keep text-muted">
      {isQuiet ? `살금살금 모드라 알림은 가지 않아요. ${josa(partnerName, "이", "가")} 자기 캐릭터를 보러 오면 보여요` : `${partnerName}에게 알림이 가요`}
    </p>
  </Modal>
);
