import { QuestionTags } from "@/features/questions/components/QuestionTags";
import { QUESTION_EXAMPLES } from "@/features/questions/questionExamples";
import { QUESTION_TYPES } from "@/features/questions/questionTypes";
import { josa } from "@/shared/lib/josa";
import { navigate } from "@/app/router";
import { ChevronIcon } from "@/shared/ui/ui";

/** 진행 중인 질문이 하나도 없을 때. 무엇을 물을지 떠올리지 않아도 되게, 눌러서 고쳐 보내는 예시를 둔다 */
export const EmptyDecide = ({ partnerName }: { partnerName: string }) => (
  <section className="py-8">
    <p className="text-center break-keep text-muted">
      둘이 정할 일이나 묻고 싶은 걸 올려 봐요.
      <br />
      {josa(partnerName, "이", "가")} 답하면 알림이 와요.
    </p>
    <h2 className="mt-8 mb-2 px-1 text-[0.9rem] text-muted">이런 질문은 어때요? 누르면 고쳐서 보낼 수 있어요.</h2>
    <ul className="flex flex-col gap-2.5">
      {QUESTION_EXAMPLES.map(({ id, title, type, options }) => (
        <li key={id}>
          <button
            type="button"
            onClick={() => navigate(`/decide/new?example=${id}`)}
            className="flex w-full items-center gap-3 rounded-3xl border border-dashed border-line bg-card p-4 text-left hover:border-ink/30"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-bold break-keep">{title}</span>
              <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] text-muted">
                <QuestionTags kind={QUESTION_TYPES[type].kind} mode={QUESTION_TYPES[type].mode} />
                {options.join(", ")}
              </span>
            </span>
            <span className="shrink-0 text-muted">
              <ChevronIcon direction="right" />
            </span>
          </button>
        </li>
      ))}
    </ul>
  </section>
);
