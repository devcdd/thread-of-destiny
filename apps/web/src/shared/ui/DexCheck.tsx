/** 먹도감과 놀도감 카드의 체크. 켜지면 초록 바탕에 흰 체크, 꺼지면 점선 동그라미다 */
export const DexCheck = ({ isOn }: { isOn: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-6 transition-transform" aria-hidden>
    {isOn ? (
      <>
        <circle cx="12" cy="12" r="10" fill="#4a9a52" />
        <path d="m7.4 12.4 3.1 3.1 6.1-6.6" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </>
    ) : (
      <>
        <circle cx="12" cy="12" r="9.4" fill="var(--color-card)" stroke="currentColor" strokeWidth={1.6} strokeDasharray="3 2.4" className="text-muted/60" />
        <path d="m7.4 12.4 3.1 3.1 6.1-6.6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="text-muted/40" />
      </>
    )}
  </svg>
);
