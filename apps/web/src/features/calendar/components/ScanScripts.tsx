import { useState } from "react";
import { SCAN_SCRIPTS_MAX, type useScanScripts } from "@/features/calendar/scanScripts";
import { haptic } from "@/shared/lib/haptics";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { FormCard, SelectRow } from "@/shared/ui/form";
import { useToast } from "@/shared/ui/Toast";
import { Button } from "@/shared/ui/ui";

const OPTION_LABEL_MAX = 60;

/** 500자까지 적을 수 있어서, 고르는 목록이 화면보다 넓어지지 않게 앞부분만 보여 준다 */
const optionLabelOf = (script: string) => {
  const letters = [...script.replace(/\s+/g, " ")];
  return letters.length > OPTION_LABEL_MAX ? `${letters.slice(0, OPTION_LABEL_MAX).join("")}…` : letters.join("");
};

/** 사진으로 일정 등록에서 적은 요청 글을 저장하고, 저장해 둔 글을 골라 입력칸에 채운다 */
export const ScanScripts = ({ saved, script, onPick }: { saved: ReturnType<typeof useScanScripts>; script: string; onPick: (script: string) => void }) => {
  const toast = useToast();
  /** 적던 글을 덮어써도 되는지 묻고 있는 글 */
  const [replacing, setReplacing] = useState<string>();
  const [forgetting, setForgetting] = useState<string>();
  const { scripts } = saved;
  const current = script.trim();
  const isSaved = scripts.includes(current);
  const isFull = scripts.length >= SCAN_SCRIPTS_MAX;

  const save = () => {
    if (saved.save(script)) {
      haptic("success");
      toast("적은 글을 저장했어요");
    } else {
      haptic("error");
      toast("이 기기에 저장하지 못했어요", "error");
    }
  };
  const pick = (next: string) => {
    if (current && !isSaved) return setReplacing(next);
    haptic("selection");
    onPick(next);
  };
  const note = scripts.length === 0 ? "자주 쓰는 글은 저장해 두고 골라 쓸 수 있어요." : isFull && current && !isSaved ? `${SCAN_SCRIPTS_MAX}개까지 저장할 수 있어요. 안 쓰는 글을 골라 지워 주세요.` : undefined;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-end gap-2">
        {note && <span className="mr-auto text-[0.8rem] break-keep text-muted">{note}</span>}
        {isSaved ? (
          <Button size="sm" onClick={() => setForgetting(current)}>
            저장해 둔 글 지우기
          </Button>
        ) : (
          <Button size="sm" disabled={!current || isFull} onClick={save}>
            이 글 저장하기
          </Button>
        )}
      </div>
      {scripts.length > 0 && (
        <FormCard>
          <SelectRow
            label="저장해 둔 글"
            placeholder="저장해 둔 글 고르기"
            options={[{ id: "", label: "고르지 않음" }, ...scripts.map(each => ({ id: each, label: optionLabelOf(each) }))]}
            value={isSaved ? current : ""}
            onChange={pick}
          />
        </FormCard>
      )}
      {replacing !== undefined && (
        <ConfirmDialog
          title="적던 글을 바꿀까요?"
          description="적던 글은 저장하지 않아서 사라져요."
          confirmLabel="바꾸기"
          onConfirm={() => onPick(replacing)}
          onClose={() => setReplacing(undefined)}
        />
      )}
      {forgetting !== undefined && (
        <ConfirmDialog title="저장해 둔 글을 지울까요?" description="목록에서만 지워요. 입력칸에 적힌 글은 그대로 남아요." confirmLabel="지우기" onConfirm={() => saved.forget(forgetting)} onClose={() => setForgetting(undefined)}>
          <p className="mt-2 line-clamp-4 rounded-xl bg-ink/4 px-3 py-2 text-[0.9rem] break-words whitespace-pre-wrap">{forgetting}</p>
        </ConfirmDialog>
      )}
    </div>
  );
};
