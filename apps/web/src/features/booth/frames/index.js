// 보여 주는 순서대로 모은 전체 목록
import photo from "./photo.js";
import print from "./print.js";
import screen from "./screen.js";
import scene from "./scene.js";
import pattern from "./pattern.js";
import app from "./app.js";
import plain from "./plain.js";

export const GROUPS = [
  { id: "plain", name: "단색", note: "바탕색 하나로 깔끔하게" },
  { id: "photo", name: "필름과 사진", note: "네 컷 부스에서 가장 익숙한 모양" },
  { id: "print", name: "인쇄물", note: "잡지, 표, 신문처럼 글자가 함께 찍히는 콘셉트" },
  { id: "screen", name: "화면과 만화", note: "창, 재생 화면, 말풍선이 사진을 감싸요" },
  { id: "scene", name: "분위기", note: "장식이 사진 위로 넘어와요" },
  { id: "pattern", name: "무늬", note: "바탕 무늬가 주인공이에요" },
  { id: "season", name: "계절", note: "그때만 꺼내 쓰는 프레임. 여름은 수족관이 맡아요" },
  { id: "app", name: "운명의 실", note: "앱의 실과 찾아가기 수단으로 꾸민 프레임" },
];
export const FRAMES = [...plain, ...photo, ...print, ...screen, ...scene, ...pattern, ...app];
export { LAYOUTS, drawFrame, matchWeight } from "./kit.js";
