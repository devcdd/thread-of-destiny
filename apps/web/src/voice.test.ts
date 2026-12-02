import { describe, expect, it } from "vitest";
import { buildWave, decodeWave, encodeWave, formatVoiceDuration, levelOf, liveBars, pickVoiceMimeType, resampleWave } from "./voice";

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

describe("levelOf", () => {
  it("작은 소리를 키우고 1을 넘기지 않는다", () => {
    expect(levelOf(0)).toBe(0);
    expect(levelOf(0.0625)).toBe(0.5);
    expect(levelOf(0.25)).toBe(1);
    expect(levelOf(1)).toBe(1);
  });
});

describe("liveBars", () => {
  it("0.1초마다 가장 큰 값으로 묶는다", () => {
    const samples = [
      { atMs: 10, level: 0.2 },
      { atMs: 50, level: 0.5 },
      { atMs: 120, level: 0.3 },
      { atMs: 250, level: 0.1 },
    ];
    expect(liveBars(samples, 10)).toEqual([0.5, 0.3, 0.1]);
  });

  it("가장 최근 막대만 남긴다", () => {
    const samples = [
      { atMs: 10, level: 0.5 },
      { atMs: 120, level: 0.3 },
      { atMs: 250, level: 0.1 },
    ];
    expect(liveBars(samples, 2)).toEqual([0.3, 0.1]);
  });

  it("못 잰 구간은 앞의 값을 잇는다", () => {
    expect(
      liveBars(
        [
          { atMs: 10, level: 0.4 },
          { atMs: 350, level: 0.2 },
        ],
        10,
      ),
    ).toEqual([0.4, 0.4, 0.4, 0.2]);
  });

  it("잰 것이 없으면 비어 있다", () => {
    expect(liveBars([], 10)).toEqual([]);
  });
});

describe("buildWave", () => {
  it("가장 큰 소리를 255로 맞추고 빈 칸은 앞의 값을 잇는다", () => {
    const samples = [
      { atMs: 0, level: 0.25 },
      { atMs: 500, level: 0.5 },
    ];
    expect(buildWave(samples, 1000, 4)).toEqual([128, 128, 255, 255]);
  });

  it("조용한 녹음은 꽉 차게 키우지 않는다", () => {
    expect(buildWave([{ atMs: 0, level: 0.05 }], 1000, 2)).toEqual([64, 64]);
  });

  it("녹음 길이를 넘긴 값은 마지막 칸에 넣는다", () => {
    const samples = [
      { atMs: 0, level: 0.5 },
      { atMs: 1200, level: 1 },
    ];
    expect(buildWave(samples, 1000, 2)).toEqual([128, 255]);
  });

  it("잰 것이 없으면 파형을 만들지 않는다", () => {
    expect(buildWave([], 1000)).toBeUndefined();
  });
});

describe("resampleWave", () => {
  it("줄일 때는 구간에서 가장 큰 값을 쓴다", () => {
    expect(resampleWave([10, 200, 30, 40], 2)).toEqual([200, 40]);
    expect(resampleWave([10, 200, 30, 40], 3)).toEqual([10, 200, 40]);
  });

  it("늘릴 때는 같은 값을 되풀이한다", () => {
    expect(resampleWave([10, 200], 4)).toEqual([10, 10, 200, 200]);
  });

  it("그릴 자리가 없으면 비어 있다", () => {
    expect(resampleWave([10, 200], 0)).toEqual([]);
    expect(resampleWave([], 4)).toEqual([]);
  });
});

describe("encodeWave, decodeWave", () => {
  it("묶었다 풀면 같은 값이다", () => {
    expect(encodeWave([0, 1, 128, 255])).toBe("AAGA/w==");
    expect(decodeWave("AAGA/w==")).toEqual([0, 1, 128, 255]);
  });

  it("파형이 없거나 풀 수 없으면 undefined다", () => {
    expect(decodeWave(undefined)).toBeUndefined();
    expect(decodeWave("%%%")).toBeUndefined();
  });
});
