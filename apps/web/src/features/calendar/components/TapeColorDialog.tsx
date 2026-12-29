import { useState } from "react";
import { TAPE_COLORS, tapeStyle } from "@/features/calendar/decos";
import { Button, Modal } from "@/shared/ui/ui";
import { ColorPicker } from "./ColorPicker";

interface ITapeColorDialogProps {
  pattern: string;
  color: string;
  recent: string[];
  onPick: (color: string) => void;
  onClose: () => void;
}

/** 테이프 색을 고르는 창 */
export const TapeColorDialog = ({ pattern, color: initial, recent, onPick, onClose }: ITapeColorDialogProps) => {
  const [color, setColor] = useState(initial);
  return (
    <Modal label="테이프 색 고르기" title="테이프 색 고르기" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <span aria-hidden className="block h-7 rounded-sm" style={{ background: tapeStyle(pattern, color)?.background }} />
        <ColorPicker colors={TAPE_COLORS.map(each => each.color)} recent={recent} value={color} onPick={setColor} />
        <Button variant="primary" size="lg" onClick={() => onPick(color)}>
          이 색으로 붙이기
        </Button>
      </div>
    </Modal>
  );
};
