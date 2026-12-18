import { useEffect, useState } from "react";
import type { IQuestionSummary } from "@/features/questions/api";
import { useQuestions } from "@/features/questions/queries";
import { navigate } from "@/app/router";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Button, cx, PersonDots, PinIcon } from "@/shared/ui/ui";
import { QuestionTags } from "@/features/questions/components/QuestionTags";

const statusOf = (q: IQuestionSummary, partnerName: string) => {
  if (q.mineAnswered && q.partnerAnswered) return { text: "둘 다 답했어요", tone: "text-muted" };
  if (q.mineAnswered) return { text: `${partnerName}의 답을 기다려요`, tone: "text-muted" };
  return { text: "내 답을 기다려요", tone: "text-thread font-bold" };
};

const TABS = [
  { archived: false, label: "진행 중", path: "/decide" },
  { archived: true, label: "보관함", path: "/decide?view=archived" },
];

/** 질문별로 모아 두고 제목이나 선택지로 찾는다. 고정한 질문은 맨 위에, 보관한 질문은 보관함에 둔다 */
export const DecideList = ({
  archived,
  partnerName,
  colors,
}: {
  archived: boolean;
  partnerName: string;
  colors: { mine: string; partner: string };
}) => {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  // 글자를 칠 때마다 부르지 않게 잠깐 기다렸다가 찾는다. 찾는 동안은 앞 결과를 그대로 보여 준다.
  useEffect(() => {
    const timer = setTimeout(() => setSearched(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);
  const questionsQuery = useQuestions(searched, archived);
  const questions = questionsQuery.data;
  const error = questionsQuery.error?.message;

  return (
    <main className="relative mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader hasActions>
        <h1 className="text-[1.3rem] font-bold whitespace-nowrap">소곤소곤</h1>
      </PageHeader>
      <div className="flex gap-2">
        <input
          data-search
          value={query}
          enterKeyHint="search"
          placeholder="질문이나 선택지로 찾기"
          onChange={event => setQuery(event.target.value)}
          className="h-10 min-w-0 flex-1 rounded-full border border-line bg-card px-4 outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
        <Button variant="primary" className="h-10 shrink-0" onClick={() => navigate("/decide/new")}>
          새 질문
        </Button>
      </div>
      <div role="tablist" className="mt-3 flex gap-1">
        {TABS.map(tab => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={tab.archived === archived}
            onClick={() => navigate(tab.path, { replace: true })}
            className={cx(
              "rounded-full px-3.5 py-1.5 text-[0.9rem]",
              tab.archived === archived ? "bg-ink font-bold text-paper" : "text-muted hover:bg-card hover:text-ink",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 text-center text-thread">{error}</p>}
      {questions === undefined && !error && <p className="animate-[fade-in_200ms_400ms_both] py-16 text-center text-muted">불러오는 중</p>}
      {questions?.length === 0 && (
        <p className="py-16 text-center text-muted">
          {query ? "찾는 질문이 없어요" : archived ? "보관한 질문이 없어요" : "아직 질문이 없어요. 첫 질문을 던져 봐요!"}
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-2.5">
        {questions?.map(q => {
          const status = statusOf(q, partnerName);
          return (
            <li key={q.id}>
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
                  {q.pokedAt && (
                    <span className="shrink-0 rounded-full bg-thread/15 px-2 py-0.5 text-[0.8rem] text-thread">콕! 찔렸어요</span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem]">
                  <QuestionTags kind={q.kind} mode={q.mode} />
                  <span className={status.tone}>{status.text}</span>
                  {q.messageCount > 0 && <span className="text-muted">대화 {q.messageCount}</span>}
                  <PersonDots
                    className="ml-auto self-end"
                    mine={q.mineAnswered ? colors.mine : undefined}
                    partner={q.partnerAnswered ? colors.partner : undefined}
                  />
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      <PageFooter />
    </main>
  );
};
