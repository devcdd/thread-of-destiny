import { formatTime } from "@/shared/lib/dates";

const koreanDayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

/** 서버 시각이 한국 시간으로 며칠인지(YYYY-MM-DD) */
export const koreanDayOf = (iso: string) => koreanDayFormat.format(new Date(iso));

/**
 * 메시지마다 앞에 날짜 구분선을 둘 날(day)과 뒤에 시각을 붙일지(showTime). 날이 바뀌는 자리에만 day가 있다.
 * 같은 사람이 같은 날 같은 분에 이어 보낸 메시지는 마지막 것에만 시각을 붙인다
 */
export const chatLayoutOf = (messages: readonly { authorId: string; createdAt: string }[]) => {
  const minuteOf = (iso: string) => `${koreanDayOf(iso)} ${formatTime(iso)}`;
  return messages.map((message, index) => {
    const previous = messages[index - 1];
    const next = messages[index + 1];
    const day = koreanDayOf(message.createdAt);
    return {
      day: !previous || koreanDayOf(previous.createdAt) !== day ? day : undefined,
      showTime: !next || next.authorId !== message.authorId || minuteOf(next.createdAt) !== minuteOf(message.createdAt),
    };
  });
};

/** 말풍선 아래에 붙는 글자. 수정한 메시지는 시각을 붙이지 않는 자리에서도 수정했다고 알린다 */
export const messageMetaOf = (message: { createdAt: string; editedAt?: string | null }, showTime: boolean) =>
  [message.editedAt ? "수정됨" : undefined, showTime ? formatTime(message.createdAt) : undefined].filter(Boolean).join(" · ") || undefined;
