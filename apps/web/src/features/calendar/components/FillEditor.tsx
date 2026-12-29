import { useState } from "react";
import type { IFillPaint } from "@/features/calendar/api";
import { FILL_COLORS, FILL_OPACITY, FILL_PATTERNS, fillBackground, parseHex } from "@/features/calendar/decos";
import { useDeleteDecoPresetMutation, useSaveDecoPresetMutation } from "@/features/calendar/mutations";
import { RAINBOW } from "@/shared/lib/colors";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { newId } from "@/shared/lib/newId";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { FIELD } from "@/shared/ui/form";
import { Button, cx, Modal, Segmented } from "@/shared/ui/ui";

/** id가 있으면 저장한 배경을 수정하고, 없으면 paint에서 시작해 새로 저장한다 */
export interface IFillDraft {
  id?: string;
  paint: IFillPaint;
}

const SWATCH = "relative size-8 rounded-full border-2 transition-transform after:absolute after:-inset-1.5";

/** 배경의 무늬와 색, 투명도를 골라 저장하는 창 */
export const FillEditor = ({ draft, onSaved, onClose }: { draft: IFillDraft; onSaved: (id: string) => void; onClose: () => void }) => {
  const [paint, setPaint] = useState(draft.paint);
  const [hexText, setHexText] = useState(draft.paint.color);
  const [isAskingDelete, setIsAskingDelete] = useState(false);
  const saveMutation = useSaveDecoPresetMutation();
  const deleteMutation = useDeleteDecoPresetMutation();
  const isHexValid = parseHex(hexText) !== undefined;
  const isCustom = !FILL_COLORS.includes(paint.color);
  const isDirty = paint.style !== draft.paint.style || paint.opacity !== draft.paint.opacity || hexText !== draft.paint.color;

  const title = draft.id ? "배경 수정하기" : "배경 만들기";

  const pickColor = (color: string) => {
    setPaint({ ...paint, color });
    setHexText(color);
  };
  const typeHex = (text: string) => {
    setHexText(text);
    const color = parseHex(text);
    if (color) setPaint({ ...paint, color });
  };
  const save = () => {
    const id = draft.id ?? newId();
    saveMutation.mutate(
      { id, paint },
      {
        onSuccess: () => {
          haptic("success");
          onSaved(id);
        },
      },
    );
  };

  return (
    <Modal label={title} title={title} isDirty={isDirty} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div aria-hidden className="grid grid-cols-3 overflow-hidden rounded-xl border border-line text-center text-[0.85rem]" style={{ background: fillBackground(paint) }}>
          {[24, 25, 26].map(day => (
            <span key={day} className="flex h-16 flex-col items-center gap-1 border-line pt-1.5 not-last:border-r">
              {day}
              {day === 25 && <span className="font-sans text-[0.7rem]">우리 약속</span>}
            </span>
          ))}
        </div>
        <Segmented label="무늬" isWide options={FILL_PATTERNS} value={paint.style} onChange={style => setPaint({ ...paint, style })} />
        <div>
          <div className="flex flex-wrap items-center gap-3">
            {FILL_COLORS.map(color => (
              <button
                key={color}
                type="button"
                aria-label={color}
                aria-pressed={color === paint.color}
                onClick={() => pickColor(color)}
                className={cx(SWATCH, color === paint.color ? "scale-110 border-ink" : "border-transparent")}
                style={{ background: color }}
              />
            ))}
            <label title="직접 고르기" className={cx(SWATCH, isCustom ? "scale-110 border-ink" : "border-transparent")} style={{ background: isCustom ? paint.color : RAINBOW }}>
              <input type="color" aria-label="색 직접 고르기" value={paint.color} onChange={event => pickColor(event.target.value)} className="absolute inset-0 size-full opacity-0" />
            </label>
          </div>
          <label className="mt-3 flex items-center gap-3 text-[0.95rem]">
            <span className="w-14 shrink-0">컬러값</span>
            <input
              value={hexText}
              onChange={event => typeHex(event.target.value)}
              maxLength={7}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              onKeyDown={event => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              aria-invalid={!isHexValid}
              className={cx(FIELD, "h-11 min-w-0 flex-1 font-sans")}
            />
          </label>
          {!isHexValid && <p className="mt-1 pl-17 text-[0.8rem] text-thread">#f0899d처럼 여섯 자리로 적어 주세요</p>}
        </div>
        <label className="flex items-center gap-3 text-[0.95rem]">
          <span className="w-14 shrink-0">투명도</span>
          <input
            type="range"
            min={100 - FILL_OPACITY.max}
            max={100 - FILL_OPACITY.min}
            value={100 - paint.opacity}
            aria-valuetext={`${100 - paint.opacity}%`}
            onChange={event => setPaint({ ...paint, opacity: 100 - Number(event.target.value) })}
            className="h-11 min-w-0 flex-1 accent-ink"
          />
          <span className="w-11 shrink-0 text-right tabular-nums">{100 - paint.opacity}%</span>
        </label>
        {saveMutation.isError && <p className="text-[0.85rem] text-thread">{errorText(saveMutation.error)}</p>}
        <div className="flex items-center gap-2">
          {draft.id && (
            <Button variant="ghost" size="lg" onClick={() => setIsAskingDelete(true)}>
              지우기
            </Button>
          )}
          <Button variant="primary" size="lg" className="flex-1" disabled={!isHexValid || saveMutation.isPending} onClick={save}>
            {saveMutation.isPending ? "저장하는 중" : "저장"}
          </Button>
        </div>
      </div>
      {isAskingDelete && draft.id && (
        <ConfirmDialog
          title="저장한 배경을 지울까요?"
          description="두 사람의 목록에서 모두 사라져요. 달력에 이미 깐 배경은 그대로 남아요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await deleteMutation.mutateAsync(draft.id!);
            onClose();
          }}
          onClose={() => setIsAskingDelete(false)}
        />
      )}
    </Modal>
  );
};
