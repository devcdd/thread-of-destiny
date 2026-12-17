import { describe, expect, it } from "vitest";
import { scopeSvgIds } from "./svgIds";

describe("scopeSvgIds", () => {
  it("id와 그 id를 가리키는 참조에 같은 scope를 붙인다", () => {
    const svg = '<svg><defs><clipPath id="c-1"><path d="M0 0"/></clipPath><filter id="wob"/></defs><g filter="url(#wob)"><g clip-path="url(#c-1)"/></g></svg>';
    expect(scopeSvgIds(svg, "g7")).toBe(
      '<svg><defs><clipPath id="g7-c-1"><path d="M0 0"/></clipPath><filter id="g7-wob"/></defs><g filter="url(#g7-wob)"><g clip-path="url(#g7-c-1)"/></g></svg>',
    );
  });

  it("id가 없는 그림은 그대로 둔다", () => {
    const svg = '<svg viewBox="0 0 1 1"><path d="M0 0" class="a"/></svg>';
    expect(scopeSvgIds(svg, "g7")).toBe(svg);
  });
});
