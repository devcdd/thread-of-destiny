import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropUnsentVoice, keepUnsentVoice, readUnsentVoice, unsentVoiceKey } from "./voiceDrafts";

const recording = (durationMs: number) => ({ blob: new Blob(["소리"]), durationMs });

describe("보내지 않은 녹음", () => {
  const revoked: string[] = [];
  beforeEach(() => {
    let count = 0;
    revoked.length = 0;
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${(count += 1)}`);
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(url => void revoked.push(url));
  });
  afterEach(() => vi.restoreAllMocks());

  it("사람과 글마다 따로 둔다", () => {
    const mine = unsentVoiceKey("u1", "e1");
    keepUnsentVoice(mine, recording(2000));
    expect(readUnsentVoice(mine)?.recording.durationMs).toBe(2000);
    expect(readUnsentVoice(unsentVoiceKey("u2", "e1"))).toBeUndefined();
    expect(readUnsentVoice(unsentVoiceKey("u1", "e2"))).toBeUndefined();
    dropUnsentVoice(mine);
    expect(readUnsentVoice(mine)).toBeUndefined();
  });

  it("새로 녹음하거나 지우면 앞 녹음의 미리 듣기 주소를 놓아준다", () => {
    const key = unsentVoiceKey("u1", "e1");
    keepUnsentVoice(key, recording(2000));
    keepUnsentVoice(key, recording(3000));
    expect(readUnsentVoice(key)).toMatchObject({ url: "blob:2", recording: { durationMs: 3000 } });
    dropUnsentVoice(key);
    expect(revoked).toEqual(["blob:1", "blob:2"]);
  });
});
