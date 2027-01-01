import { describe, expect, it } from "vitest";
import { DEFAULT_CHARACTER } from "@/features/pet/components/Character";
import { hidesHair, lookViewOf, pressTile, rememberWorn, savableLookOf, triedClothesOf, triedColorsOf, withHairShown, type ILookGroup, type TLookTab } from "./lookTabs";
import { CLOTH_COLOR_HEX, HAIR_COLOR_HEX } from "./options";
import type { ICharacterSpec } from "./parts.js";
import { applyItem } from "./wardrobe";

const TABS: TLookTab[] = ["머리", "얼굴", "모자", "안경", "상의", "하의", "신발", "소품"];
const GIRL: ICharacterSpec = { ...DEFAULT_CHARACTER, back: ["twintail", "#e8695a"], lashes: true };
const { red, sky, mint } = CLOTH_COLOR_HEX;

const viewOf = (tab: TLookTab, spec = GIRL) => lookViewOf(tab, spec, { hasBackHair: true });
const groupOf = (tab: TLookTab, spec = GIRL, label?: string) => viewOf(tab, spec).groups.find(group => !label || group.label === label)!;
const colorLabelsOf = (tab: TLookTab, spec = GIRL) => viewOf(tab, spec).colors.map(color => color.label);
const dressed = (...ids: string[]) => ids.reduce(applyItem, GIRL);

describe("외형 분류", () => {
  it.each(TABS)("%s에서 지금 고른 것이 칸 목록에 있다", tab => {
    for (const { items, value } of viewOf(tab).groups) expect(Object.keys(items)).toContain(value);
  });

  it("지금 고른 것의 이름을 보여 준다", () => {
    const spec = dressed("hat:beret", "glasses:round", "top:hoodie", "shoes:red", "held:book");
    expect(TABS.map(tab => viewOf(tab, spec).name)).toEqual(["바가지, 양갈래", "동그란 눈, 미소", "베레모", "동글 안경", "후드", "반바지", "빨강 신발", "책"]);
    expect((["모자", "안경", "소품"] as const).map(tab => viewOf(tab).name)).toEqual(["모자 없음", "안경 없음", "소품 없음"]);
    expect(viewOf("신발", { ...GIRL, shoes: "#123456" }).name).toBe("다른 색 신발");
  });

  it("남자 캐릭터는 뒷머리 묶음이 없다", () => {
    const view = lookViewOf("머리", GIRL, { hasBackHair: false });
    expect(view.groups.map(group => group.label)).toEqual(["앞머리"]);
    expect(view.name).toBe("바가지");
  });

  it.each(["top:dress", "top:raincoat"])("%s를 입으면 하의를 고를 수 없는 까닭을 알린다", id => {
    const view = viewOf("하의", dressed(id));
    expect(view.groups).toEqual([]);
    expect(view.blocked).toContain("상의를 바꾸면");
    expect(viewOf("하의").blocked).toBeUndefined();
  });
});

describe("벗기", () => {
  it.each<[TLookTab, string, string, (spec: ICharacterSpec) => readonly unknown[] | undefined]>([
    ["모자", "모자", "beret", spec => spec.hat],
    ["안경", "안경", "round", spec => spec.glasses],
    ["소품", "소품", "donut", spec => spec.right],
    ["소품", "소품", "book", spec => spec.both],
    ["머리", "뒷머리", "bob", spec => spec.back],
  ])("%s의 %s에서 고른 칸(%s)을 다시 누르면 벗는다", (tab, label, name, partOf) => {
    const worn = pressTile(groupOf(tab, GIRL, label), name);
    expect(partOf(worn)?.[0]).toBe(name);
    const bare = pressTile(groupOf(tab, worn, label), name);
    expect(partOf(bare)).toBeUndefined();
    expect(groupOf(tab, bare, label).value).toBe("none");
  });

  it("하의도 벗고, 없음이 없는 묶음은 다시 눌러도 그대로다", () => {
    expect(pressTile(groupOf("하의"), "shorts").bottom[0]).toBe("none");
    for (const tab of ["상의", "얼굴"] as const) {
      const group = groupOf(tab);
      expect(groupOf(tab, pressTile(group, group.value)).value).toBe(group.value);
    }
  });

  it("벗었다가 다시 입혀도 전에 고른 색이 남는다", () => {
    const spec = dressed("hat:beret", "hatcolor:sky", "glasses:round", "glassescolor:mint", "bottomcolor:sky", "held:balloon");
    const holding: ICharacterSpec = { ...spec, right: ["balloon", mint] };
    const last = rememberWorn({}, holding);
    const bare: ICharacterSpec = { ...holding, hat: undefined, glasses: undefined, bottom: ["none", mint], right: undefined };
    const wear = (tab: TLookTab, name: string) => lookViewOf(tab, bare, { hasBackHair: true, last: rememberWorn(last, bare) }).groups[0]!.wear(name);
    expect(wear("모자", "cap").hat?.slice(0, 2)).toEqual(["cap", sky]);
    expect(wear("안경", "heart").glasses).toEqual(["heart", mint]);
    expect(wear("하의", "jeans").bottom).toEqual(["jeans", sky]);
    expect(wear("소품", "gift").both).toEqual(["gift", mint]);
  });
});

describe("색 견본", () => {
  it("상의는 옷 색과 포인트 색을 따로 고르고, 포인트 색을 칠할 곳이 없는 옷은 옷 색만 고른다", () => {
    expect(colorLabelsOf("상의", dressed("top:hoodie"))).toEqual(["옷 색", "포인트 색"]);
    expect(colorLabelsOf("상의", dressed("top:tee"))).toEqual(["옷 색"]);
    const [cloth, accent] = viewOf("상의", dressed("top:hoodie")).colors;
    expect(cloth!.wear("sky").top).toEqual(["hoodie", sky, "#e8695a"]);
    expect(accent!.wear("sky").top).toEqual(["hoodie", "#ffffff", sky]);
  });

  it("벗은 것과 색을 칠할 곳이 없는 것은 색을 보여 주지 않는다", () => {
    expect(colorLabelsOf("모자")).toEqual([]);
    expect(colorLabelsOf("모자", dressed("hat:cap"))).toEqual(["모자 색"]);
    expect(colorLabelsOf("모자", dressed("hat:sprout"))).toEqual([]);
    expect(colorLabelsOf("하의", dressed("bottom:none"))).toEqual([]);
    expect(colorLabelsOf("하의", dressed("bottom:leatherpants"))).toEqual([]);
    expect(colorLabelsOf("소품", dressed("held:donut"))).toEqual([]);
    expect(colorLabelsOf("소품", dressed("held:gift"))).toEqual(["소품 색"]);
  });

  it("손에 든 것은 한 손이든 두 손이든 든 채로 색만 바뀐다", () => {
    const colorOf = (id: string) => viewOf("소품", dressed(id)).colors[0]!;
    expect(colorOf("held:balloon").wear("red").right).toEqual(["balloon", red]);
    expect(colorOf("held:gift").wear("sky").both).toEqual(["gift", sky]);
  });

  it("신발은 색을 칸으로 고르고, 잠긴 색을 열 수 있게 색 칸을 넘긴다", () => {
    const view = viewOf("신발");
    expect(view.colors).toEqual([]);
    expect(view.groups[0]!.color?.slot).toBe("shoes");
    expect(view.groups[0]!.value).toBe("white");
    expect(view.groups[0]!.wear("red").shoes).toBe(red);
  });

  it("머리 색은 앞머리 모양을 그대로 두고 색만 바꾼다", () => {
    expect(viewOf("머리").colors[0]!.wear("blonde").hair).toEqual([GIRL.hair[0], HAIR_COLOR_HEX.blonde]);
  });
});

describe("칸 그림", () => {
  const spec = dressed("hat:cap", "glasses:round", "top:hoodie", "held:book");
  const previewOf = (group: ILookGroup) => group.previewOf(group.value);

  it("고르는 것을 가리는 것은 벗겨서 보여 준다", () => {
    const hair = previewOf(groupOf("머리", spec));
    expect([hair.hat, hair.top[0], hair.both]).toEqual([undefined, "long", undefined]);
    expect(previewOf(groupOf("얼굴", spec)).glasses).toBeUndefined();
    expect(previewOf(groupOf("상의", spec)).both).toBeUndefined();
  });

  it("손 분류에서는 그 물건을 든 모습을 보여 준다", () => {
    const group = groupOf("소품", spec);
    expect(group.previewOf("donut").right?.[0]).toBe("donut");
    expect(group.previewOf("none").both).toBeUndefined();
    expect(group.cropOf("book")).not.toBe(group.cropOf("donut"));
  });
});

describe("사기 전에 입혀 본 옷", () => {
  const canWear = (id: string) => ["hat:none", "hat:cap", "glasses:none", "top:tee", "top:dress", "bottom:shorts", "held:none"].includes(id);
  const saved = dressed("top:tee", "bottom:shorts");

  it("갖고 있지 않은 옷만 고른다", () => {
    expect(triedClothesOf(dressed("top:tee", "hat:cap"), canWear)).toEqual([]);
    expect(triedClothesOf(dressed("top:hoodie", "hat:beret", "bottom:jeans", "held:book"), canWear)).toEqual(["hat:beret", "top:hoodie", "bottom:jeans", "held:book"]);
  });

  it("원피스에 덮인 안 산 하의는 사지 않고 저장된 하의로 돌린다", () => {
    const spec = dressed("bottom:jeans", "top:dress");
    expect(triedClothesOf(spec, canWear)).toEqual([]);
    expect(savableLookOf(spec, saved, () => false).bottom).toEqual(saved.bottom);
    expect(savableLookOf(dressed("bottom:jeans", "top:tee"), saved, () => true).bottom[0]).toBe("jeans");
  });
});

describe("열기 전에 입혀 본 색", () => {
  const free = ["haircolor:black", "hatcolor:red", "glassescolor:black", "topcolor:white", "accent:red", "bottomcolor:blue", "shoes:white"];
  const canWear = (id: string) => [...free, "accent:navy"].includes(id);

  it("잠긴 색만 고른다", () => {
    expect(triedColorsOf(dressed("top:hoodie", "accent:navy"), canWear)).toEqual([]);
    expect(triedColorsOf(dressed("top:hoodie", "haircolor:pink", "topcolor:sky", "accent:mint", "shoes:red"), canWear)).toEqual(["haircolor:pink", "topcolor:sky", "accent:mint", "shoes:red"]);
  });

  it.each([
    ["포인트가 없는 상의", ["top:hoodie", "accent:mint", "top:tee"], (spec: ICharacterSpec) => spec.top[2], CLOTH_COLOR_HEX.navy],
    ["원피스에 덮인 하의", ["bottomcolor:mint", "top:dress"], (spec: ICharacterSpec) => spec.bottom[1], CLOTH_COLOR_HEX.blue],
    ["색이 없는 모자", ["hat:cap", "hatcolor:mint", "hat:sprout"], (spec: ICharacterSpec) => spec.hat?.[1], CLOTH_COLOR_HEX.red],
  ])("%s에 남은 잠긴 색은 열지 않고 쓸 수 있는 색으로 저장한다", (_, ids, colorOf, usable) => {
    const spec = dressed(...ids);
    expect(colorOf(spec)).toBe(mint);
    expect(triedColorsOf(spec, canWear)).toEqual([]);
    expect(colorOf(savableLookOf(spec, dressed("top:hoodie", "accent:navy"), canWear))).toBe(usable);
  });

  it("보이는 색은 그대로 두고 저장한다", () => {
    const spec = dressed("top:hoodie", "topcolor:sky");
    expect(savableLookOf(spec, GIRL, canWear)).toEqual(spec);
  });
});

describe("머리를 고르는 동안의 미리 보기", () => {
  it.each(["hat:cap", "hat:beret", "top:hoodie"])("%s를 걸치고 있으면 벗은 모습을 보여 준다", id => {
    expect(hidesHair(dressed(id))).toBe(true);
    expect(hidesHair(withHairShown(dressed(id)))).toBe(false);
  });

  it("머리를 가리지 않는 것은 그대로 둔다", () => {
    const spec = dressed("hat:ribbon", "glasses:round");
    expect(hidesHair(spec)).toBe(false);
    expect(withHairShown(spec)).toEqual(spec);
  });
});
