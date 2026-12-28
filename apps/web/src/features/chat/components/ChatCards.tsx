import { navigate } from "@/app/router";
import { isMatched } from "@/features/balance/balance";
import { useBalanceGames } from "@/features/balance/queries";
import type { TGiftKind } from "@/features/gifts/api";
import { GiftArt } from "@/features/gifts/components/GiftArt";
import { PetGiftThumb } from "@/features/gifts/components/PetGiftThumb";
import { petGiftNameOf } from "@/features/gifts/petGift";
import { useGifts } from "@/features/gifts/queries";
import { useQuestion } from "@/features/questions/queries";
import { awaitsMe, listStatusOf } from "@/features/questions/questionStatus";
import { ApiError } from "@/shared/api/client";
import { inkOf } from "@/shared/lib/colors";
import { josa } from "@/shared/lib/josa";
import { cx } from "@/shared/ui/ui";
import { MegaphoneIcon } from "./ChatIcons";

const CARD = "w-[16em] max-w-[80%] rounded-2xl border border-line bg-card px-[0.875em] py-[0.75em] text-left";

/** 채팅에 올라온 정하자 질문. 상태는 질문 화면과 같은 캐시를 써서 상대가 답하면 같이 바뀐다 */
export const QuestionCard = ({ id, partnerName }: { id: string; partnerName: string }) => {
  const { data: question, error } = useQuestion(id);
  if (error instanceof ApiError && error.status === 404) return <GoneCard text="지운 질문이에요" />;
  const status = question && listStatusOf(question, partnerName);
  return (
    <button type="button" data-opens-on-tap onClick={() => navigate(`/decide/${id}`)} className={cx(CARD, "hover:border-ink/30 active:opacity-70")}>
      <span className="block text-[0.8em] font-bold text-thread">정하자</span>
      <span className="mt-0.5 block min-h-6 leading-snug font-bold break-keep">{question?.title}</span>
      <span className="mt-1.5 flex min-h-7 items-center justify-between gap-2 text-[0.85em]">
        <span className={cx("min-w-0 break-keep", status?.tone)}>{status?.text}</span>
        {question && awaitsMe(question) && <span className="shrink-0 rounded-full bg-thread px-3 py-1 font-bold text-paper">답하기</span>}
      </span>
    </button>
  );
};

/** 채팅에 올라온 밸런스게임. 둘 다 고른 게임만 올라와서 답을 바로 보여 준다 */
export const GameCard = ({ id, me, partner }: { id: string; me: { name: string; color: string }; partner: { name: string; color: string } }) => {
  const game = useBalanceGames().data?.find(item => item.id === id);
  const picks = game && [
    { ...me, choice: game.mine },
    { ...partner, choice: game.partner },
  ];
  return (
    <button type="button" data-opens-on-tap onClick={() => navigate("/decide/balance?view=results")} className={cx(CARD, "hover:border-ink/30 active:opacity-70")}>
      <span className="block text-[0.8em] font-bold text-thread">밸런스게임</span>
      <span className="mt-0.5 block min-h-6 leading-snug font-bold break-keep">{game && `${game.a} vs ${game.b}`}</span>
      {game && isMatched(game) ? (
        <span className="mt-1.5 block text-[0.85em] break-keep">둘 다 {game.mine && game[game.mine]}</span>
      ) : (
        picks?.map(({ name, color, choice }) => (
          <span key={name} className="mt-1 block text-[0.85em] break-keep">
            <span className="mr-1.5 font-bold" style={{ color: inkOf(color) }}>
              {name}
            </span>
            {choice && game?.[choice]}
          </span>
        ))
      )}
    </button>
  );
};

export const GoneCard = ({ text }: { text: string }) => <p className="rounded-2xl border border-dashed border-line px-[0.875em] py-[0.5em] leading-snug text-muted">{text}</p>;

/** 누가 누구에게 무엇을 선물했는지 채팅에 한 번 더 보여 준다. 연인 키우기 선물은 상품 id에 콜론이 들어 있다 */
export const GiftCard = ({ items, note, from, to, isMine }: { items: string[]; note: string; from: string; to: string; isMine: boolean }) => {
  const catalog = useGifts().data?.catalog;
  const first = items[0] ?? "";
  const isPetItem = first.includes(":");
  const name = isPetItem ? petGiftNameOf(items.map(item => ({ item }))) : catalog?.find(({ kind }) => kind === first)?.name;
  return (
    <div className={cx(CARD, "flex flex-col items-center text-center")}>
      {isPetItem ? <PetGiftThumb item={first} isSent={isMine} className="size-[6em]" /> : <GiftArt kind={first as TGiftKind} className="size-[6em]" />}
      <p className="mt-1 leading-snug font-bold break-keep">
        {josa(from, "이", "가")} {to}에게 선물했어요
      </p>
      <p className="mt-0.5 min-h-5 text-[0.85em] break-keep text-muted">{name}</p>
      {note && <p className="mt-2 w-full rounded-xl bg-paper px-3 py-2 text-[0.9em] leading-snug break-keep wrap-break-word whitespace-pre-wrap">{note}</p>}
    </div>
  );
};

/** 공지사항을 올리거나 수정하거나 내렸다는 카드. 누르면 지금 공지와 기록을 연다 */
export const NoticeCard = ({ body, onOpen }: { body: string; onOpen: () => void }) => (
  <button type="button" data-opens-on-tap onClick={onOpen} className={cx(CARD, "hover:border-ink/30 active:opacity-70")}>
    <span className="flex items-center gap-1 text-[0.8em] font-bold text-thread">
      <MegaphoneIcon className="size-4" />
      공지사항
    </span>
    <span className={cx("mt-0.5 line-clamp-4 leading-snug break-keep wrap-break-word whitespace-pre-wrap", !body && "text-muted")}>{body || "공지사항을 내렸어요"}</span>
  </button>
);
