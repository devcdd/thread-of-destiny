import type { IEntry } from "./api";

/** 글을 지울지 묻는 창의 설명. 같이 사라지는 것과 이용권이 어떻게 되는지 알린다 */
export const deleteEntryNote = ({
  entry,
  nameOf,
  isFree,
}: {
  entry: Pick<IEntry, "authorId" | "comments" | "photos" | "late">;
  nameOf: (userId: string) => { name: string };
  /** 이용권 없이 다시 쓸 수 있는 날인지 */
  isFree: boolean;
}) => {
  const partnerComments = entry.comments.filter(comment => comment.authorId !== entry.authorId);
  const gone: string[] = [];
  if (entry.photos.length > 0) gone.push("사진");
  if (partnerComments[0]) gone.push(`${nameOf(partnerComments[0].authorId).name}의 댓글 ${partnerComments.length}개`);
  else if (entry.comments.length > 0) gone.push("댓글");
  const note = gone.length > 0 ? `${gone.join("과 ")}도 함께 지워지고 되돌릴 수 없어요.` : "지운 글은 되돌릴 수 없어요.";
  if (entry.late) return `${note} 쓴 이용권은 돌아오지만, 그 이용권으로 다시 쓴 글에는 실타래가 쌓이지 않아요.`;
  return isFree ? note : `${note} 이 날에 다시 쓰려면 이용권이 있어야 해요.`;
};
