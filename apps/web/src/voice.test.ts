import { describe, expect, it } from "vitest";
import { formatVoiceDuration, pickVoiceMimeType } from "./voice";

describe("formatVoiceDuration", () => {
  it("분:초로 쓰고 초는 두 자리로 채운다", () => {
    expect(formatVoiceDuration(0)).toBe("0:00");
    expect(formatVoiceDuration(7_000)).toBe("0:07");
    expect(formatVoiceDuration(60_000)).toBe("1:00");
  });

  it("반올림한다", () => {
    expect(formatVoiceDuration(1_499)).toBe("0:01");
    expect(formatVoiceDuration(1_500)).toBe("0:02");
  });
});

describe("pickVoiceMimeType", () => {
  it("iOS가 재생할 수 있는 MP4를 먼저 고른다", () => {
    expect(pickVoiceMimeType(() => true)).toBe("audio/mp4");
  });

  it("MP4를 못 쓰는 파이어폭스는 WebM Opus를 고른다", () => {
    expect(pickVoiceMimeType(type => type.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
  });

  it("고를 게 없으면 브라우저 기본값에 맡긴다", () => {
    expect(pickVoiceMimeType(() => false)).toBeUndefined();
  });
});
