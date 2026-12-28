import { messagePartsOf } from "@/features/questions/messageParts";

/** 말풍선 안의 글. 주소는 눌러서 연다 */
export const MessageText = ({ body }: { body: string }) =>
  messagePartsOf(body).map((part, at) =>
    part.href ? (
      <a key={at} href={part.href} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">
        {part.text}
      </a>
    ) : (
      part.text
    ),
  );
