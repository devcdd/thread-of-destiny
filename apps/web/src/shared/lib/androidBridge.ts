/** Android 앱(apps/android의 WebShell.kt)이 addWebMessageListener로 넣어 주는 통로. 글자만 오가고 답은 onmessage로 따로 온다 */
export interface IAndroidPort {
  postMessage(message: string): void;
  onmessage: ((event: { data: string }) => void) | null;
}

interface IAnswer {
  id: number;
  ok: boolean;
  value?: unknown;
  error?: string;
}

interface IWaiting {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

/** 보낸 메시지마다 번호를 붙여 답과 잇는다. iOS의 WKScriptMessageHandlerWithReply처럼 postMessage가 앱의 답을 Promise로 돌려준다 */
export const createAndroidHandler = (port: IAndroidPort) => {
  const waiting = new Map<number, IWaiting>();
  let lastId = 0;
  port.onmessage = ({ data }) => {
    const answer = JSON.parse(data) as IAnswer;
    const caller = waiting.get(answer.id);
    if (!caller) return;
    waiting.delete(answer.id);
    if (answer.ok) caller.resolve(answer.value ?? null);
    else caller.reject(new Error(answer.error ?? "앱이 답하지 못했어요"));
  };
  return {
    postMessage: (message: unknown) =>
      new Promise<unknown>((resolve, reject) => {
        const id = ++lastId;
        waiting.set(id, { resolve, reject });
        port.postMessage(JSON.stringify({ id, message }));
      }),
  };
};
