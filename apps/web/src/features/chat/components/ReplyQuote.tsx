import type { IReplyTo } from "@/features/chat/api";
import { replyTextOf } from "@/features/chat/reply";
import { inkOf } from "@/shared/lib/colors";
import { CloseIcon, cx, TAP_AREA } from "@/shared/ui/ui";

interface IPerson {
  name: string;
  color: string;
}

const Original = ({ replyTo, person }: { replyTo: IReplyTo; person: IPerson }) => (
  <>
    {replyTo.thumbUrl && <img src={replyTo.thumbUrl} alt="" draggable={false} className="size-[2.5em] shrink-0 rounded-md bg-line object-cover" />}
    <span className="min-w-0 text-left leading-snug">
      <span className="block truncate font-bold" style={{ color: inkOf(person.color) }}>
        {person.name}에게 답장
      </span>
      <span className="block truncate text-muted">{replyTextOf(replyTo)}</span>
    </span>
  </>
);

/** 답장한 말풍선 위에 붙는 원래 메시지. 누르면 그 메시지로 간다 */
export const ReplyQuote = ({ replyTo, person, onOpen }: { replyTo: IReplyTo; person: IPerson; onOpen: () => void }) => (
  <button type="button" onClick={onOpen} className="mb-1 flex max-w-[70%] items-center gap-2 border-l-2 py-0.5 pl-2 text-[0.8em] active:opacity-60" style={{ borderColor: person.color }}>
    <Original replyTo={replyTo} person={person} />
  </button>
);

/** 입력칸 위에 붙는, 지금 답장하려는 메시지 */
export const ReplyBar = ({ replyTo, person, onCancel }: { replyTo: IReplyTo; person: IPerson; onCancel: () => void }) => (
  <div className="mx-auto max-w-3xl pb-2 sm:px-6">
    <div className="flex items-center gap-2 border-l-2 pr-1 pl-2.5 text-[0.85rem]" style={{ borderColor: person.color }}>
      <Original replyTo={replyTo} person={person} />
      <button
        type="button"
        aria-label="답장 그만두기"
        // 버튼으로 초점이 옮겨 가면 이어서 쓰는 중에 키보드가 내려간다.
        onMouseDown={event => event.preventDefault()}
        onClick={onCancel}
        className={cx("ml-auto flex size-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:opacity-60 [&_svg]:size-4", TAP_AREA)}
      >
        <CloseIcon />
      </button>
    </div>
  </div>
);
