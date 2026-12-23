import type { IQuestionExample } from "@/features/questions/questionExamples";
import type { IBalanceGame } from "./api";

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

const latestFirst = (x: string | null, y: string | null) => (y ?? "").localeCompare(x ?? "");

/** 둘 다 골라 답이 열린 게임을 최근에 열린 것부터 준다 */
export const resultsOf = (games: IBalanceGame[]) =>
  games.filter(game => game.mine && game.partner).sort((x, y) => latestFirst(x.openedAt, y.openedAt));

/** 한 명만 고른 게임을 누가 고를 차례인지로 나눈다. 상대 차례인 것은 내가 최근에 고른 것부터 준다 */
export const waitingOf = (games: IBalanceGame[]) => ({
  mine: games.filter(game => !game.mine && game.partnerAnswered),
  partner: games.filter(game => game.mine && !game.partnerAnswered).sort((x, y) => latestFirst(x.mineAt, y.mineAt)),
});

/** 상대가 나중에 골라서 열린 결과를 아직 안 봤는지. 내가 나중에 고른 것은 고르는 자리에서 이미 봤다. seenAt이 null이면 처음 여는 기기라 새것으로 치지 않는다 */
export const isUnseenResult = (game: IBalanceGame, seenAt: string | null) =>
  seenAt !== null && game.openedAt !== null && game.openedAt !== game.mineAt && (seenAt === "" || Date.parse(game.openedAt) > Date.parse(seenAt));

/** 밸런스게임을 열어 볼 까닭이 새로 생겼는지. 상대가 먼저 골라 내 차례가 된 게임이나 새로 열린 결과를 아직 모르면 그렇다 */
export const hasBalanceNews = (games: IBalanceGame[], seen: { turns: readonly string[]; resultAt: string | null }) =>
  waitingOf(games).mine.some(game => !seen.turns.includes(game.id)) || resultsOf(games).some(game => isUnseenResult(game, seen.resultAt));

export const isMatched = (game: IBalanceGame) => game.mine !== null && game.mine === game.partner;

/** 답이 갈린 게임을 정하자로 옮길 때 채울 질문. 내가 고른 쪽을 내 답으로 골라 둔다 */
export const questionOf = ({ id, a, b, mine }: IBalanceGame): IQuestionExample => ({
  id: `balance.${id}`,
  title: `${a} vs ${b}`,
  type: "together",
  options: [a, b],
  ...(mine && { answer: mine === "a" ? 0 : 1 }),
});

/** 답이 열린 게임 가운데 몇 %가 같은지 */
export const matchPercentOf = (results: IBalanceGame[]) =>
  results.length > 0 ? Math.round((results.filter(isMatched).length / results.length) * 100) : 0;
