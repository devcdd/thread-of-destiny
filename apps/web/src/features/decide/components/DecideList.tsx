import { useEffect, useState } from "react";
import { type IQuestionSummary } from "@/features/questions/api";
import { useQuestions } from "@/features/questions/queries";
import { groupQuestions, groupTitleOf } from "@/features/questions/questionSections";
import { listStatusOf } from "@/features/questions/questionStatus";
import { navigate } from "@/app/router";
import { AuthorLegend } from "@/shared/ui/AuthorLegend";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { Button, ChevronIcon, cx, PersonDots, PinIcon, TAP_AREA_Y } from "@/shared/ui/ui";
import { EmptyDecide } from "./EmptyDecide";
import { WhisperTabs } from "./WhisperTabs";
import { QuestionTags } from "@/features/questions/components/QuestionTags";

interface IColors {
  mine: string;
  partner: string;
}

const TABS = [
  { archived: false, label: "진행 중", place: "진행 중인 질문", path: "/decide" },
  { archived: true, label: "보관함", place: "보관함", path: "/decide?view=archived" },
] as const;

const QuestionCard = ({ question: q, partnerName, colors }: { question: IQuestionSummary; partnerName: string; colors: IColors }) => {
  const status = listStatusOf(q, partnerName);
  return (
    <button
      type="button"
      onClick={() => navigate(`/decide/${q.id}`)}
      className="w-full rounded-3xl border border-line bg-card p-4 text-left hover:border-ink/30"
    >
      <div className="flex items-start gap-2">
        {q.pinnedAt && (
          <span className="mt-0.5 shrink-0 text-thread">
            <PinIcon className="size-4.5" />
            <span className="sr-only">고정한 질문</span>
          </span>
        )}
        <span className="min-w-0 flex-1 font-bold break-keep">{q.title}</span>
        {q.pokedAt && !q.laterAt && <span className="shrink-0 rounded-full bg-thread/15 px-2 py-0.5 text-[0.8rem] text-thread">콕! 찔렸어요</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem]">
        <span className={status.tone}>{status.text}</span>
        <QuestionTags kind={q.kind} mode={q.mode} />
        {q.messageCount > 0 && <span className="text-muted">대화 {q.messageCount}</span>}
        {(q.unreadCount ?? 0) > 0 && <span className="font-bold text-thread">새 대화 {q.unreadCount}</span>}
        <PersonDots
          className="ml-auto self-end"
          mine={q.mineAnswered ? colors.mine : undefined}
          partner={q.partnerAnswered ? colors.partner : undefined}
        />
      </div>
    </button>
  );
};

/** 질문별로 모아 두고 질문과 선택지, 답, 대화로 찾는다. 진행 중은 고정한 질문, 답할 질문, 상대를 기다리는 질문, 답한 질문 차례로 묶는다 */
export const DecideList = ({
  archived,
  partnerName,
  colors,
}: {
  archived: boolean;
  partnerName: string;
  colors: IColors;
}) => {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  // 글자를 칠 때마다 부르지 않게 잠깐 기다렸다가 찾는다. 찾는 동안은 앞 결과를 그대로 보여 준다.
  useEffect(() => {
    const timer = setTimeout(() => setSearched(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);
  const questionsQuery = useQuestions(searched, archived);
  const groups = questionsQuery.data && groupQuestions(questionsQuery.data.pages);
  const elsewhere = questionsQuery.data?.pages[0]?.elsewhere ?? 0;
  const [here, there] = archived ? [TABS[1], TABS[0]] : TABS;

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        <h1 className="text-[1.3rem] font-bold whitespace-nowrap">소곤소곤</h1>
      </PageHeader>
      <WhisperTabs value="decide" />
      <div className="flex gap-2">
        <input
          data-search
          type="search"
          value={query}
          enterKeyHint="search"
          placeholder="질문, 답, 대화로 찾기"
          aria-label="질문, 답, 대화로 찾기"
          onChange={event => setQuery(event.target.value)}
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
        <Button variant="primary" className="h-10 shrink-0" onClick={() => navigate("/decide/new")}>
          새 질문
        </Button>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div role="tablist" className="flex gap-1">
          {TABS.map(tab => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={tab.archived === archived}
              onClick={() => navigate(tab.path, { replace: true })}
              className={cx(
                "rounded-full px-3.5 py-1.5 text-[0.9rem] whitespace-nowrap",
                TAP_AREA_Y,
                tab.archived === archived ? "bg-ink font-bold text-paper" : "text-muted hover:bg-card hover:text-ink",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {/* 카드 오른쪽의 점은 답한 사람이다. */}
        {groups && groups.length > 0 && <AuthorLegend colors={colors} partnerName={partnerName} className="min-w-0 shrink pr-1" />}
      </div>
      {groups === undefined && <LoadState query={questionsQuery} />}
      {groups?.length === 0 &&
        (query || archived ? (
          <p className={cx("text-center text-muted", elsewhere > 0 ? "pt-16" : "py-16")}>
            {elsewhere > 0 ? `${here.place}에는 없어요` : query ? "찾는 질문이 없어요" : "보관한 질문이 없어요"}
          </p>
        ) : (
          <EmptyDecide partnerName={partnerName} />
        ))}
      {groups?.map((group, index) => {
        const title = groupTitleOf(group, partnerName);
        // 묶음이 다음 쪽으로 이어지면 받은 만큼만 센 수라서 더 있다고 알린다.
        const hasMore = index === groups.length - 1 && questionsQuery.hasNextPage;
        return (
          <section key={group.section ?? "all"} className="mt-4">
            {title && (
              <h2 className="mb-2 px-1 text-[0.9rem] text-muted">
                {title.text}
                {title.count !== undefined && <span className="ml-1 font-bold text-thread">{`${title.count}${hasMore ? "+" : ""}`}</span>}
              </h2>
            )}
            <ul className="flex flex-col gap-2.5">
              {group.questions.map(q => (
                <li key={q.id}>
                  <QuestionCard question={q} partnerName={partnerName} colors={colors} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {elsewhere > 0 && !questionsQuery.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button onClick={() => navigate(there.path, { replace: true })}>
            {there.place}에서 {elsewhere}개 {groups?.length ? "더 " : ""}찾았어요
            <ChevronIcon direction="right" />
          </Button>
        </div>
      )}
      <LoadMore query={questionsQuery} />
      <PageFooter />
    </main>
  );
};
