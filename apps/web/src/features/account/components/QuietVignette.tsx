/**
 * 살금살금 모드를 켜 둔 동안 화면을 살짝 어둡게 하고 천천히 움직이는 비네팅으로 가장자리를 더 어둡게 덮는다. 켠 것을 잊지 않게 어느 화면에서나 보인다.
 * 글을 쓰는 팝업(z-45)은 덮고, 사진을 제 색으로 봐야 하는 사진 뷰어와 촬영 화면(z-60)은 덮지 않는다
 */
export const QuietVignette = () => (
  <div aria-hidden className="quiet-vignette pointer-events-none fixed inset-0 z-[55] motion-safe:animate-[fade-in_400ms_ease-out]" />
);
