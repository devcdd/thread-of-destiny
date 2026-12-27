// 단색: tones에 { name, bg, ink }만 더하면 색이 늘어난다. 사진에서 뽑은 색은 화면이 tones 뒤에 붙인다
import { B, T } from "./kit.js";

const solid = {
  id: "solid", name: "단색", group: "plain", fonts: ["Do Hyeon"],
  about: "배경색 하나에 이름과 날짜만 적어요. 색 값을 더하면 색이 늘어나요.",
  over: "사진을 덮는 것이 없어요",
  tones: [
    { name: "하양", bg: "#ffffff", ink: "#2d2b28" },
    { name: "검정", bg: "#161616", ink: "#ffffff" },
    { name: "크림", bg: "#f6ecd9", ink: "#5a4632" },
    { name: "분홍", bg: "#f8c9d4", ink: "#8f3350" },
    { name: "하늘", bg: "#bcd9f0", ink: "#2c537a" },
    { name: "연두", bg: "#cfe3b4", ink: "#41602a" },
    { name: "보라", bg: "#cdbff0", ink: "#4a3a86" },
    { name: "빨강", bg: "#c4463c", ink: "#ffffff" },
  ],
  grid: { top: 48, side: 46, bottom: 230, gx: 24, gy: 24, r: 6 },
  draw(c) {
    const { W, H, t, foot, text } = c, s = c.strip;
    return { back: B(0, 0, W, H, t.bg), front: T(W / 2, foot.y + 122, c.say(text.a + " ♥ " + text.b), { size: s ? 56 : 76, font: c.font("Do Hyeon"), fill: t.ink, max: W - 120 }) + T(W / 2, foot.y + 170, c.sub, { size: s ? 28 : 34, font: c.font("Do Hyeon"), fill: t.ink, ls: 2 }) };
  },
};

export default [solid];
