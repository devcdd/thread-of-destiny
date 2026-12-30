/** 만나기에서 다니는 장소. 서버의 server/internal/pet/meet.go와 이름이 같다. myHome과 partnerHome은 보는 사람 기준이다 */
export const VENUE_IDS = ["myHome", "partnerHome", "village", "park", "beach"] as const;
export type TVenueId = (typeof VENUE_IDS)[number];

export const isVenueId = (value: unknown): value is TVenueId => typeof value === "string" && (VENUE_IDS as readonly string[]).includes(value);
