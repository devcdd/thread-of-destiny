// 저장소를 막은 브라우저(사파리 개인 정보 보호 모드 등)에서는 읽으면 비어 있고 저장은 건너뛴다. 기기에 남기는 값은 모두 잃어도 기본값으로 돌아갈 뿐이다.
export const storage = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // 저장하지 못해도 화면은 그대로 쓴다.
    }
  },
  remove: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // 저장하지 못해도 화면은 그대로 쓴다.
    }
  },
  /** 깨진 JSON도 없는 것으로 본다 */
  getJson: <T>(key: string): T | undefined => {
    const raw = storage.get(key);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  },
  /** undefined면 지운다 */
  setJson: (key: string, value: unknown) => (value === undefined ? storage.remove(key) : storage.set(key, JSON.stringify(value))),
};
