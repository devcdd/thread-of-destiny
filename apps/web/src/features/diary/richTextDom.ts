import { fromSegments, toSegments, type IRichText, type ISegment, type TMarkType } from "./richText";

// 서식 입력칸(contenteditable)의 DOM과 IRichText를 오간다.
// 줄은 브라우저가 Enter를 칠 때 만드는 모양대로 <div> 하나에 한 줄씩, 빈 줄은 <div><br></div>로 둔다.

const MARK_TAGS: Record<TMarkType, string> = { bold: "b", italic: "i", underline: "u", strike: "s" };

const TAG_MARKS: Record<string, TMarkType> = {
  B: "bold",
  STRONG: "bold",
  I: "italic",
  EM: "italic",
  U: "underline",
  INS: "underline",
  S: "strike",
  STRIKE: "strike",
  DEL: "strike",
};

const BLOCK_TAGS = new Set(["DIV", "P", "LI", "UL", "OL", "BLOCKQUOTE", "PRE", "H1", "H2", "H3", "H4", "H5", "H6", "SECTION", "ARTICLE"]);

const isBlock = (node: Node) => node instanceof HTMLElement && BLOCK_TAGS.has(node.tagName);

const hasContent = (node: Node): boolean => {
  if (node.nodeType === Node.TEXT_NODE) return (node.nodeValue ?? "").length > 0;
  if (!(node instanceof HTMLElement)) return false;
  return node.tagName === "BR" || [...node.childNodes].some(hasContent);
};

// 줄의 마지막에 놓인 <br>은 빈 줄에 커서를 둘 자리일 뿐이고 줄바꿈으로 보이지 않는다.
const isPlaceholderBreak = (br: Node, root: Node) => {
  let node = br;
  while (node !== root) {
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (hasContent(next)) return false;
    }
    const parent = node.parentNode;
    if (!parent || parent === root || isBlock(parent)) return true;
    node = parent;
  }
  return true;
};

const typesOf = (element: HTMLElement, inherited: TMarkType[]) => {
  const types = new Set(inherited);
  const tagMark = TAG_MARKS[element.tagName];
  if (tagMark) types.add(tagMark);
  // 브라우저에 따라 태그 대신 style로 서식을 넣거나, 굵은 글자 안에서 font-weight: normal로 서식을 끈다.
  const { fontWeight, fontStyle, textDecorationLine, textDecoration } = element.style;
  if (fontWeight) {
    if (fontWeight === "bold" || fontWeight === "bolder" || Number(fontWeight) >= 600) types.add("bold");
    else types.delete("bold");
  }
  if (fontStyle) {
    if (fontStyle === "italic" || fontStyle === "oblique") types.add("italic");
    else types.delete("italic");
  }
  const decoration = `${textDecorationLine} ${textDecoration}`;
  if (decoration.includes("underline")) types.add("underline");
  if (decoration.includes("line-through")) types.add("strike");
  return [...types];
};

export const readDom = (root: HTMLElement): IRichText => {
  const segments: ISegment[] = [];
  // 블록이 끝났으면 다음 내용은 새 줄에서 시작한다. 뒤에 내용이 더 없으면 줄을 바꾸지 않는다.
  let pendingBreak = false;
  let lineEmpty = true;
  const push = (text: string, types: TMarkType[]) => {
    if (pendingBreak) {
      segments.push({ text: "\n", types: [] });
      pendingBreak = false;
    }
    if (!text) return;
    segments.push({ text, types });
    lineEmpty = text.endsWith("\n");
  };
  const walk = (node: Node, types: TMarkType[]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      // pre-wrap이 아닌 곳에서 붙여 넣은 글은 이어진 공백이 줄바꿈 없는 공백(U+00A0)으로 들어온다.
      push((node.nodeValue ?? "").replace(/ /g, " "), types);
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") {
      if (!isPlaceholderBreak(node, root)) push("\n", []);
      return;
    }
    const block = node !== root && isBlock(node);
    if (block) {
      if (pendingBreak || !lineEmpty) {
        segments.push({ text: "\n", types: [] });
        lineEmpty = true;
      }
      pendingBreak = false;
    }
    const own = node === root ? types : typesOf(node, types);
    node.childNodes.forEach(child => walk(child, own));
    if (block) pendingBreak = true;
  };
  walk(root, []);
  return fromSegments(segments);
};

export const writeDom = (root: HTMLElement, rich: IRichText) => {
  const lines: ISegment[][] = [[]];
  for (const { text, types } of toSegments(rich)) {
    text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ text: part, types });
    });
  }
  const blocks = lines.map(line => {
    const block = document.createElement("div");
    if (line.length === 0) block.append(document.createElement("br"));
    for (const { text, types } of line) {
      let node: Node = document.createTextNode(text);
      for (const type of [...types].reverse()) {
        const wrapper = document.createElement(MARK_TAGS[type]);
        wrapper.append(node);
        node = wrapper;
      }
      block.append(node);
    }
    return block;
  });
  root.replaceChildren(...(rich.body ? blocks : []));
};
