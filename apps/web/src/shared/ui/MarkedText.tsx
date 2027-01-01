import { markMatches, snippetOf } from "@/shared/lib/searchText";

/** 찾은 말을 굵게 칠한 글. 긴 글은 찾은 곳 조금 앞부터 보여 준다 */
export const MarkedText = ({ text, q }: { text: string; q: string }) =>
  markMatches(snippetOf(text, q), q).map((part, index) =>
    part.isMatch ? (
      <mark key={index} className="bg-transparent font-bold text-thread">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
