import type { IBalanceGame, TBalanceCategory } from "./api";

export const BALANCE_CATEGORIES: { id: TBalanceCategory; label: string }[] = [
  { id: "love", label: "우리 사이" },
  { id: "fun", label: "재미로" },
];

export const inCategories = (games: IBalanceGame[], categories: readonly TBalanceCategory[]) =>
  categories.length === 0 ? games : games.filter(game => categories.includes(game.category));

/** 내가 고를 차례대로 준다. 상대가 먼저 고른 것이 앞에, 건너뛴 것은 건너뛴 순서대로 맨 뒤에 온다 */
export const queueOf = (games: IBalanceGame[], skipped: readonly string[]) => {
  const left = games.filter(game => !game.mine);
  const fresh = left.filter(game => !skipped.includes(game.id));
  return [
    ...fresh.filter(game => game.partnerAnswered),
    ...fresh.filter(game => !game.partnerAnswered),
    ...skipped.flatMap(id => left.find(game => game.id === id) ?? []),
  ];
};

/** 내가 고른 게임을 최근에 고른 것부터 준다 */
export const playedOf = (games: IBalanceGame[]) =>
  games.filter(game => game.mine).sort((x, y) => (y.mineAt ?? "").localeCompare(x.mineAt ?? ""));

/** 둘 다 고른 게임 가운데 몇 개가 같은지 */
export const matchOf = (games: IBalanceGame[]) => {
  const opened = games.filter(game => game.mine && game.partner);
  const matched = opened.filter(game => game.mine === game.partner).length;
  return { opened: opened.length, matched, percent: opened.length > 0 ? Math.round((matched / opened.length) * 100) : 0 };
};
