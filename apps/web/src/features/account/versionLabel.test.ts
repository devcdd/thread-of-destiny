import { describe, expect, it } from "vitest";
import { versionLabel, webBuildLabel } from "./versionLabel";

describe("webBuildLabel", () => {
  it("빌드 시각을 한국 시간으로 보여 준다", () => {
    expect(webBuildLabel("2026-12-19T15:04:05.000Z")).toBe("2026.12.20 00:04");
  });

  it("시각이 아닌 버전은 그대로 둔다", () => {
    expect(webBuildLabel("a1b2c3d")).toBe("a1b2c3d");
  });
});

describe("versionLabel", () => {
  it("앱에서는 앱 버전과 빌드 번호를 웹 빌드 앞에 둔다", () => {
    expect(versionLabel({ version: "1.2.0", build: "34" }, "2026-12-19T03:00:00.000Z")).toBe("앱 1.2.0 (34), 웹 2026.12.19 12:00");
  });

  it("브라우저에서는 웹 빌드만 보여 준다", () => {
    expect(versionLabel(undefined, "2026-12-19T03:00:00.000Z")).toBe("웹 2026.12.19 12:00");
  });
});
