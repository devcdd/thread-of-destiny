import { toSegments, type IRichText, type TMarkType } from "@/features/diary/richText";
import { cx } from "@/shared/ui/ui";

// 밑줄과 취소선은 같은 CSS 속성이라 둘 다 걸리면 한 번에 적어야 한다.
const classOf = (types: TMarkType[]) => {
  const underline = types.includes("underline");
  const strike = types.includes("strike");
  return cx(
    types.includes("bold") && "font-bold",
    types.includes("italic") && "italic",
    underline && strike ? "[text-decoration-line:underline_line-through]" : underline ? "underline" : strike && "line-through",
    (underline || strike) && "underline-offset-2",
  );
};

/** 서식을 입힌 본문. 줄바꿈과 이어진 공백을 그대로 보이게 하는 클래스는 부르는 쪽이 준다. 버튼 안에 넣을 때는 as를 span으로 준다 */
export const RichText = ({ body, marks, className, as: Tag = "p" }: IRichText & { className?: string; as?: "p" | "span" }) => (
  <Tag className={className}>
    {toSegments({ body, marks }).map(({ text, types }, index) =>
      types.length === 0 ? text : (
        <span key={index} className={classOf(types)}>
          {text}
        </span>
      ),
    )}
  </Tag>
);
