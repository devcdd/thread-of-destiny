import { jolts } from "./jolts.mjs";

const TITLES = { cover: "얼굴을 가림", stick: "막대로 접힘", droop: "팔꿈치가 들리고 손이 늘어짐" };
/** 얼굴을 가리거나 괴는 것이 그 동작인 것 */
const MEANT = { cover: ["yawn", "blush", "eat"], stick: [], droop: [] };

/** 손이 얼굴 앞을 지나거나 팔이 접힌 막대처럼 보이는 동안을 동작마다 더해서 긴 순서로 적는다 */
export const arms = async (names, { showsAll = false, limit = 60, ...options }) => {
  const found = await jolts(names, { ...options, isQuiet: true });
  const sums = new Map();
  for (const { clip, who, hand, act, fault, from, seconds } of found.flatMap(each => each.passages)) {
    if (!showsAll && MEANT[fault].includes(act)) continue;
    const key = [fault, clip, who, hand, act].join();
    const sum = sums.get(key) ?? { clip, who, hand, act, fault, seconds: 0, times: [] };
    sum.seconds += seconds;
    sum.times.push(`${from.toFixed(2)}+${seconds.toFixed(2)}`);
    sums.set(key, sum);
  }
  for (const [fault, title] of Object.entries(TITLES)) {
    const rows = [...sums.values()].filter(each => each.fault === fault).sort((a, b) => b.seconds - a.seconds);
    console.log(`${title}: ${rows.length}곳, 모두 ${rows.reduce((sum, { seconds }) => sum + seconds, 0).toFixed(2)}초`);
    for (const { clip, who, hand, act, seconds, times } of rows.slice(0, limit)) console.log(`${seconds.toFixed(2).padStart(6)}초  ${clip} ${who} ${hand} (${act})  ${times.slice(0, 5).join(" ")}`);
  }
};
