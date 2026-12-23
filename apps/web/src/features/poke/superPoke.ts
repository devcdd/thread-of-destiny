/** 슈퍼 찌르기 한 번에 담을 수 있는 최대 횟수. 서버 SuperPokesMax와 맞춘다 */
export const SUPER_POKE_MAX = 1000;

/** 꾹 누르는 동안 step번째에 올릴 횟수. 간격을 더 줄이면 진동과 그림도 그만큼 자주 돌아서, 간격은 두고 50번째부터 두 번씩 센다 */
export const superPokeAmount = (step: number) => (step < 50 ? 1 : 2);

/** 서버 superPokeMessage와 같은 문장. 앱을 열었을 때 뒤늦게 흔들며 띄우는 토스트에 쓴다 */
export const superPokeMessage = (name: string, count: number) => `${name}님이 슈퍼 찌르기로 ${count.toLocaleString("ko-KR")}번 찔렀어요!`;

/** detail에 찌른 횟수를 담아 window에 보내면 SuperPokeWatcher가 상대가 슈퍼 찌르기를 한 것처럼 알린다. 개발 모드에서만 쓴다 */
export const DEV_SUPER_POKE_EVENT = "tod:dev-super-poke";
