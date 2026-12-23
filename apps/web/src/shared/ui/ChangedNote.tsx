/** 수정 창을 열어 둔 사이 상대가 같은 것을 고쳤을 때 띄우는 안내. 이때 저장하면 서버가 409로 막는다. what은 조사까지 붙인 이름이다 */
export const ChangedNote = ({ what }: { what: string }) => (
  <p role="status" className="rounded-xl bg-thread/10 px-3 py-2 text-[0.85rem] break-keep text-thread-strong">
    상대가 방금 {what} 수정했어요. 이 창을 닫았다가 다시 열면 바뀐 내용을 볼 수 있어요.
  </p>
);
