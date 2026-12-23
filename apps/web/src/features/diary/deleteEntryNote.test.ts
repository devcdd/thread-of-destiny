import { describe, expect, it } from "vitest";
import type { IComment, IPhoto } from "./api";
import { deleteEntryNote } from "./deleteEntryNote";

const comment = (authorId: string) => ({ authorId }) as IComment;
const entry = { authorId: "me", comments: [] as IComment[], photos: [] as IPhoto[], late: false };
const note = (over: Partial<typeof entry>, isFree = true) => deleteEntryNote({ entry: { ...entry, ...over }, nameOf: () => ({ name: "도윤" }), isFree });

describe("deleteEntryNote", () => {
  it("글에 붙은 것이 없으면 되돌릴 수 없다는 것만 알린다", () => {
    expect(note({})).toBe("지운 글은 되돌릴 수 없어요.");
  });

  it("상대 댓글이 같이 지워지면 누구의 댓글인지 밝힌다", () => {
    expect(note({ comments: [comment("me")], photos: [{} as IPhoto] })).toBe("사진과 댓글도 함께 지워지고 되돌릴 수 없어요.");
    expect(note({ comments: [comment("me"), comment("you"), comment("you")], photos: [{} as IPhoto] })).toBe("사진과 도윤의 댓글 2개도 함께 지워지고 되돌릴 수 없어요.");
  });

  it("다시 쓸 때 이용권이 드는지, 쓴 이용권이 어떻게 되는지 알린다", () => {
    expect(note({}, false)).toContain("다시 쓰려면 이용권이 있어야 해요");
    expect(note({ late: true }, false)).toContain("쓴 이용권은 돌아오지만");
    expect(note({ late: true }, false)).not.toContain("다시 쓰려면");
  });
});
