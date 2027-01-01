import { badgeInfoOf } from "@/features/pet/badges";
import { findItemOf } from "@/features/pet/meet/finds";
import { isPlantId, plantLabelOf } from "@/features/pet/meet/garden";
import { itemLabelOf } from "@/features/pet/wardrobe";
import type { IPointMove } from "./api";

type TLabelSource = Omit<IPointMove, "at">;

const LABELS: Record<string, (move: TLabelSource) => string> = {
  entry: ({ count }) => (count > 1 ? `끄적끄적 ${count}번` : "끄적끄적"),
  attendance: () => "출석",
  find: ({ detail }) => `줍도감 ${findItemOf(detail)?.name ?? ""}`.trim(),
  task: () => "오늘의 할 일",
  badge: ({ detail, count }) => (count > 1 ? `배지 보상 ${count}개` : `배지 ${badgeInfoOf(detail)?.name ?? ""}`.trim()),
  garden: ({ detail }) => `텃밭 ${isPlantId(detail) ? plantLabelOf(detail) : ""}`.trim(),
  level: ({ detail, count }) => (count > 1 || !detail ? `애정 레벨 보상 ${count}개` : detail),
  trip: ({ detail }) => `찾아가기 ${detail}`,
  meet: () => "찾아가기에서 만남",
  admin: ({ amount, detail }) => (amount < 0 ? "운영자가 거둠" : ["운영자가 보냄", detail].filter(Boolean).join(": ")),
  exchange: () => "받은 선물 바꾸기",
  pass: ({ detail }) => `지난 날짜 쓰기 ${detail || "이용권"}`,
  unlink: ({ detail }) => detail || "예전 상대와 쓴 실타래",
  gift: ({ detail }) => `${detail} 선물`.trim(),
  item: ({ detail, count }) => (count > 1 ? `${itemLabelOf(detail)} 외 ${count - 1}개` : itemLabelOf(detail)),
  "gender-swap": () => "성별 교환권",
  rename: () => "이름 변경권",
  "super-poke-reset": () => "슈퍼 찌르기 초기화권",
  booth: () => "네컷 만들기",
};

/** 실타래가 늘거나 준 까닭 한 줄. 서버가 새로 보내기 시작한 reason이면 받았는지 썼는지만 쓴다 */
export const pointMoveLabel = (move: TLabelSource) => LABELS[move.reason]?.(move) ?? (move.amount > 0 ? "받은 실타래" : "쓴 실타래");
