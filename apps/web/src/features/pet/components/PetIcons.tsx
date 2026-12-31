import { isValidElement, useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { useIsRelief } from "@/features/pet/relief";
import { cx, YarnIcon } from "@/shared/ui/ui";

export const INK = "#2d2b28";

/** 같은 그림인지 알아보는 글. 부모가 다시 그려질 때마다 children이 새로 만들어져서 내용으로 견준다 */
const markOf = (node: ReactNode): string => {
  if (Array.isArray(node)) return node.map(markOf).join();
  if (!isValidElement<Record<string, unknown>>(node)) return String(node ?? "");
  const { children, ...props } = node.props;
  return `${typeof node.type === "string" ? node.type : ""}${JSON.stringify(props)}${markOf(children as ReactNode)}`;
};

/** 이만큼(ms) 기다려도 구운 그림이 나오지 않으면 SVG를 보인다 */
const BAKE_WAIT_MS = 600;
/** 한 번 받은 뒤로는 이미 구운 아이콘을 첫 화면부터 바로 놓는다 */
let baker: typeof import("@/features/pet/doodleBaker") | undefined;

interface IDoodleProps {
  children: ReactNode;
  className?: string;
}

/** 앱에서 쓰는 손그림 아이콘. 연인 키우기에서는 볼록하게 구운 그림으로, 다른 화면과 위젯, 네이티브 지도에서는 SVG로 그린다 */
export const Doodle = (props: IDoodleProps) => (useIsRelief() ? <ReliefDoodle {...props} /> : <FlatDoodle {...props} />);

const FlatDoodle = ({ children, className = "size-10", ref }: IDoodleProps & { ref?: Ref<SVGSVGElement> }) => {
  const id = `doodle${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg ref={ref} viewBox="0 0 48 48" className={className} fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <defs>
        <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves={2} seed={4} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={1.6} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      <g filter={`url(#${id})`}>{children}</g>
    </svg>
  );
};

/** SVG로 자리를 잡아 두고, 볼록하게 구운 그림이 나오면 바꾼다. 납작한 그림이 번쩍이지 않게 굽는 동안에는 SVG를 숨긴다 */
const ReliefDoodle = ({ children, className = "size-10" }: IDoodleProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [baked, setBaked] = useState<{ mark: string; icon: HTMLCanvasElement }>();
  const mark = markOf(children);
  const childrenRef = useRef(children);
  useLayoutEffect(() => {
    childrenRef.current = children;
  });
  useLayoutEffect(() => {
    let isGone = false;
    let stop: (() => void) | void;
    const svg = svgRef.current;
    const width = (svg ?? canvasRef.current)?.clientWidth ?? 0;
    const show = () => void (svg && (svg.style.opacity = ""));
    const begin = () => {
      stop = baker?.bakeDoodle(childrenRef.current, width, icon => {
        if (isGone) return;
        if (icon) setBaked({ mark, icon });
        else show();
      });
    };
    if (svg) svg.style.opacity = "0";
    const giveUp = setTimeout(show, BAKE_WAIT_MS);
    if (baker) begin();
    else
      import("@/features/pet/doodleBaker").then(loaded => {
        baker = loaded;
        if (!isGone) begin();
      }, show);
    return () => {
      isGone = true;
      clearTimeout(giveUp);
      stop?.();
      show();
    };
  }, [mark]);
  const icon = baked?.mark === mark ? baked.icon : undefined;
  useLayoutEffect(() => {
    if (icon) canvasRef.current?.getContext("2d")?.drawImage(icon, 0, 0);
  }, [icon]);
  if (icon) return <canvas ref={canvasRef} width={icon.width} height={icon.height} className={className} aria-hidden />;
  return (
    <FlatDoodle ref={svgRef} className={className}>
      {children}
    </FlatDoodle>
  );
};

/** 밥 주기. 김을 두른 주먹밥 */
export const RiceBallIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 7.5c3.2-.2 6 2.6 8.6 7.4 3.4 6.2 7.6 12.4 7 18.6-.5 4.8-4.8 7.2-15.6 7.1-10.6.2-15.6-2-16-7.2-.4-5.6 3.8-12.2 7.4-18.6C18 10 20.8 7.6 24 7.5Z" fill="#ffffff" />
    <path d="M17.8 28.6c4-.6 8.4-.5 12.6.1l.3 12c-4.3.4-9 .4-13.3 0Z" fill="#44567a" />
    <path d="M19.6 31.4v6.4M28.6 31.6l-.2 6.2" stroke="#ffffff" strokeWidth={1.4} opacity={0.5} />
    <path d="M14.2 22.4l1.6.6M31.8 21.6l1.4-.8" strokeWidth={2} opacity={0.35} />
    <ellipse cx="16" cy="25.6" rx="2.4" ry="1.4" fill="#ffb3b8" stroke="none" />
    <ellipse cx="32.2" cy="25.6" rx="2.4" ry="1.4" fill="#ffb3b8" stroke="none" />
  </Doodle>
);

/** 재우기. 잠든 초승달과 별 */
export const MoonIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M27.8 6.8c-8.2 1.6-13.6 8.4-13 16.6.6 8.6 8 15 16.6 14.4 3.2-.2 6-1.4 8.4-3.2-9.6.4-17.2-6.6-17.4-15.6-.2-4.6 1.8-9 5.4-12.2Z" fill="#f6cf5f" />
    <path d="M18.6 22.8c1.2.9 2.6.9 3.8 0" strokeWidth={2.2} />
    <ellipse cx="18.6" cy="27" rx="2" ry="1.2" fill="#ffb3b8" stroke="none" />
    <path d="M37 9.4l.9 2.4 2.5.4-1.9 1.6.5 2.5-2.1-1.3-2.2 1.2.6-2.5-1.8-1.7 2.5-.3Z" fill="#fff6ec" strokeWidth={1.8} />
    <path d="M8.4 13.2h3.4l-3.4 3.6h3.6" strokeWidth={2} />
  </Doodle>
);

/** 안아주기. 두 팔로 감싼 하트 */
export const HugIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 38.6c-7.6-5.2-13.2-10-13.2-16.4 0-4 2.8-6.8 6.4-6.8 3 0 5.4 2 6.8 5.2 1.4-3.2 3.8-5.2 6.8-5.2 3.6 0 6.4 2.8 6.4 6.8 0 6.4-5.6 11.2-13.2 16.4Z" fill="#e8695a" />
    <path d="M17 19.8c-1-.3-2 .4-2.2 1.6" stroke="#ffffff" strokeWidth={2} />
    <path d="M5.6 25.2c1.4 4 4.6 7 8.8 7.6 1.6.2 2.8-.8 2.6-2.2-.2-1.2-1.4-1.8-2.6-1.6" fill="#ffe3cf" />
    <path d="M42.4 25.2c-1.4 4-4.6 7-8.8 7.6-1.6.2-2.8-.8-2.6-2.2.2-1.2 1.4-1.8 2.6-1.6" fill="#ffe3cf" />
  </Doodle>
);

/** 쓰다듬기. 위아래로 흔드는 손바닥 */
export const PatIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path
      d="M15.4 25.4V14.2c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v8.6-12c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v12-10.4c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v11.4-6.6c0-1.6 1.1-2.6 2.4-2.6s2.4 1 2.4 2.6v12.4c0 7.4-4.6 12-11.4 12-4.6 0-7.4-2-9.8-5.4l-4.4-6.4c-.9-1.3-.6-2.8.5-3.6 1.2-.8 2.6-.5 3.6.6Z"
      fill="#ffe3cf"
    />
    <path d="M8.4 9.6c1.4-1.6 3-2.6 4.8-3M37.8 6.4c1.8.4 3.4 1.4 4.6 3" strokeWidth={2} />
    <ellipse cx="23" cy="33.6" rx="2.4" ry="1.4" fill="#ffb3b8" stroke="none" />
  </Doodle>
);

/** 상점에서 아직 사지 않은 옷 */
export const LockIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M16 21v-5.4c0-4.8 3.6-8.2 8-8.2s8 3.4 8 8.2V21" strokeWidth={4} />
    <path d="M11.2 21.2c8.4-.6 17.2-.6 25.6 0 .8 5.8.8 12 0 17.8-8.4.8-17.2.8-25.6 0-.8-5.8-.8-12 0-17.8Z" fill="#f6cf5f" strokeWidth={4} />
    <path d="M24 28v4.4" strokeWidth={4} />
  </Doodle>
);

/** 간식 주기. 한 입 베어 문 초코칩 쿠키 */
export const CookieIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 7.6c4.4-.2 8.4 1.6 11.2 4.6-1.6 1.6-1.2 4 .8 5.2 1.2.8 2.8.6 3.8-.4 1.6 2.8 2.2 6 1.8 9.4-1 8.4-8.4 14.4-17 14-8.8-.4-15.6-7.8-15.2-16.6.4-8.8 6.8-15.8 14.6-16.2Z" fill="#e2b07a" />
    <circle cx="18" cy="18.4" r="1.8" fill={INK} stroke="none" />
    <circle cx="27.6" cy="24.6" r="1.8" fill={INK} stroke="none" />
    <circle cx="17.4" cy="30.2" r="1.8" fill={INK} stroke="none" />
    <circle cx="28.4" cy="33.8" r="1.6" fill={INK} stroke="none" />
    <circle cx="34.4" cy="27.6" r="1.4" fill={INK} stroke="none" />
    <path d="M40.8 9.4l.6 1.2M43.6 13l1.2.2" strokeWidth={2} />
  </Doodle>
);

/** 산책가기. 끈을 묶은 운동화 */
export const WalkIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M7.6 31.6c-.4-4.2.2-9 1.6-12.4 1-2.2 3.6-2.4 5.2-.8 2.6 2.6 5.6 3.4 8.6 1.6l3.4 4.2c4.4 1.2 9.6 2 13 4.2 2.2 1.4 2.4 3.6 1.6 5.2H8.4c-.6-.4-.8-1.2-.8-2Z" fill="#8fb4e3" />
    <path d="M7.8 33.6h33.4c-.2 1.8-1.2 3.6-3.2 3.6H10.6c-1.6 0-2.8-1.6-2.8-3.6Z" fill="#ffffff" />
    <path d="M17.4 22.4l2.6 2.2M20.6 21.6l2.4 2.6M15.2 24.4l2.2 1.8" strokeWidth={2} />
    <path d="M4 14.6c1.4-.6 3-.8 4.4-.4M3.6 20.4h3" strokeWidth={2} opacity={0.6} />
  </Doodle>
);

/** 노래 불러주기. 붙은 음표 두 개 */
export const SingIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M18.4 33.6V12.4l19.2-4.6v21" />
    <path d="M18.4 17.4l19.2-4.6" strokeWidth={4} />
    <ellipse cx="13.8" cy="34" rx="5.4" ry="4.2" fill="#b9a4e6" transform="rotate(-16 13.8 34)" />
    <ellipse cx="33" cy="29.2" rx="5.4" ry="4.2" fill="#b9a4e6" transform="rotate(-16 33 29.2)" />
    <path d="M6.6 12.4l1.6-2.4M9 16.4l2.6-.8" strokeWidth={2} opacity={0.6} />
  </Doodle>
);

/** 사랑해. 하트가 든 말풍선 */
export const LoveIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 7.8c9.6-.2 17 5.6 17 13.2 0 7.4-7.2 13-16.4 13.2-1.6 0-3.2-.2-4.6-.4l-6.6 5c-.8.6-1.8 0-1.6-1l1-5.6C8.6 30 6.8 25.8 6.8 21.2 7 13.6 14.4 8 24 7.8Z" fill="#fff6ec" />
    <path d="M24 28.4c-4-2.8-7-5.4-7-8.8 0-2.2 1.6-3.8 3.6-3.8 1.6 0 2.8 1 3.4 2.6.6-1.6 1.8-2.6 3.4-2.6 2 0 3.6 1.6 3.6 3.8 0 3.4-3 6-7 8.8Z" fill="#e8695a" />
  </Doodle>
);

/** 꾸미기 탭: 머리. 앞머리를 내린 머리 */
export const HairIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M9.6 30c-1.4-12 5-20.6 14.4-20.6S39.8 18 38.4 30c.4 4.6 0 8.6-1.4 10.4H11c-1.4-1.8-1.8-5.8-1.4-10.4Z" fill="#7a5238" />
    <path d="M13.6 26.4c0 9 4.6 14 10.4 14s10.4-5 10.4-14c-3.6 1.2-7 1.8-10.4 1.8s-6.8-.6-10.4-1.8Z" fill="#ffe3cf" />
    <circle cx="20" cy="32" r="1.2" fill={INK} stroke="none" />
    <circle cx="28" cy="32" r="1.2" fill={INK} stroke="none" />
  </Doodle>
);

/** 안경 분류. 짙은 알이 반짝이는 선글라스 */
export const GlassesIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M6.4 18.6c-.8-2.6-.4-5 1.4-6.6M41.6 18.6c.8-2.6.4-5-1.4-6.6" />
    <path d="M6.6 18.4c4.6-1 9.6-1 14.2 0 .8 7.4-1.4 13.4-7.2 13.4S5.8 25.8 6.6 18.4Z" fill="#7f9ccb" />
    <path d="M27.2 18.4c4.6-1 9.6-1 14.2 0 .8 7.4-1.4 13.4-7.2 13.4s-7.8-6-7-13.4Z" fill="#7f9ccb" />
    <path d="M20.8 20.6c2-1.4 4.4-1.4 6.4 0" />
    <path d="M11 26.4l3.4-5M31.6 26.4l3.4-5" stroke="#ffffff" strokeWidth={2} opacity={0.85} />
  </Doodle>
);

/** 꾸미기 탭: 모자. 챙이 있는 야구 모자 */
export const CapIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M9 30c-.4-10 6.4-17 15-17s15.4 7 15 17Z" fill="#8fb4e3" />
    <path d="M7.6 29.4c10.6-2.6 22.2-2.6 32.8 0 1.4 4.4-34.2 4.4-32.8 0Z" fill="#e8695a" />
    <path d="M24 13.4v-2" strokeWidth={3.4} />
    <path d="M17.4 18.4c-1.4 2.2-2 5-2 8" strokeWidth={1.6} opacity={0.4} />
  </Doodle>
);

/** 꾸미기 탭: 옷. 반팔 티셔츠 */
export const ShirtIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M18 9.6c1.6 2.4 3.6 3.4 6 3.4s4.4-1 6-3.4l9.4 5-3.6 7.4-4-1.6.4 19.2H15.8l.4-19.2-4 1.6-3.6-7.4Z" fill="#f6a06b" />
    <path d="M20.8 22.6h6.4" strokeWidth={1.8} opacity={0.4} />
  </Doodle>
);

/** 상점 칸: 하의. 반바지 */
export const ShortsIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M11.6 12.4h24.8l3.4 23.6-11.6 1.2L24 22.6l-4.2 14.6L8.2 36Z" fill="#7f9ccb" />
    <path d="M11.8 16.8h24.4" strokeWidth={1.8} opacity={0.45} />
  </Doodle>
);

/** 꾸미기 탭과 소품 칸: 손. 손바닥을 편 손 */
export const HandIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path
      d="M17.2 43 14.6 33c-1.6-2.8-4.6-6-6.6-8.6-1.6-2.2.8-4.6 3-3.2 1.6 1 3 2.6 4 4L14.4 14c0-3.6 5.6-3.6 5.6 0l.2 8 .2-11c0-3.6 5.8-3.6 5.8 0v11l.4-9c.2-3.4 5.6-3.2 5.4.2l-.2 9.8.6-5.4c.2-3.2 5-3 4.8.2L36.4 31c-.4 5-1.6 8.8-3.4 12Z"
      fill="#ffe3cf"
    />
    <path d="M20 33.4c2.4 1.6 6 1.8 8.8.4" strokeWidth={1.6} opacity={0.4} />
  </Doodle>
);

/** 꾸미기 탭: 얼굴. 웃는 얼굴 */
export const FaceIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 8.4c9.4 0 15.6 6 15.6 15.6S33.4 39.6 24 39.6 8.4 33.6 8.4 24 14.6 8.4 24 8.4Z" fill="#ffe3cf" />
    <circle cx="18" cy="22" r="1.8" fill={INK} stroke="none" />
    <circle cx="30" cy="22" r="1.8" fill={INK} stroke="none" />
    <path d="M19.6 28.4c2.4 2.4 6.4 2.4 8.8 0" />
    <ellipse cx="14.4" cy="27.6" rx="2.6" ry="1.6" fill="#ffb3b8" stroke="none" />
    <ellipse cx="33.6" cy="27.6" rx="2.6" ry="1.6" fill="#ffb3b8" stroke="none" />
  </Doodle>
);

/** 집 꾸미기와 가구 칸. 창문이 달린 작은 집 */
export const HouseIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M11.4 22.4v16.4h25.2V22.4" fill="#fdf3e6" />
    <path d="M6.8 24.4 24 9.4l17.2 15c-11.4-1-23-1-34.4 0Z" fill="#e8695a" />
    <path d="M20.6 38.8v-8.6c0-1.8 1.4-3 3.4-3s3.4 1.2 3.4 3v8.6" fill="#c9966b" />
    <path d="M30.2 27.4h4v4h-4Z" fill="#cfe6f7" strokeWidth={1.8} />
  </Doodle>
);

/** 연인 키우기를 가리키는 그림. 하트를 품은 손바닥 대신 큰 하트 */
export const CareIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 39c-8.6-5.8-15-11.4-15-18 0-4.6 3.2-8 7.4-8 3.4 0 5.8 2 7.6 5 1.8-3 4.2-5 7.6-5 4.2 0 7.4 3.4 7.4 8 0 6.6-6.4 12.2-15 18Z" fill="#f7b2c4" />
    <path d="M15.4 19.4c.6-1.6 1.8-2.6 3.2-2.8" stroke="#ffffff" strokeWidth={2.4} />
  </Doodle>
);

/** 상점. 줄무늬 차양을 단 작은 가게 */
export const ShopIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M10.4 21.6v17.6h27.2V21.6" fill="#fdf3e6" />
    <path d="M8.2 12.4c.4-1.6 1.4-2.6 3-2.6h25.6c1.6 0 2.6 1 3 2.6l1.8 8.4H6.4Z" fill="#ffffff" />
    <path d="M14.6 9.8 13 20.8M21.6 9.8l-.8 11M26.4 9.8l.8 11M33.4 9.8l1.6 11" strokeWidth={2} />
    <path d="M9.8 10.4 6.6 20.6h6.6l1.6-10.8ZM20.8 9.8l-.4 11h7.2l-.4-11ZM33.2 9.8l1.6 10.8h6.6l-3.2-10.2Z" fill="#e8695a" stroke="none" />
    <path d="M6.4 20.8c0 2.4 1.6 3.6 3.4 3.6s3.4-1.2 3.4-3.6c0 2.4 1.6 3.6 3.6 3.6s3.6-1.2 3.6-3.6c0 2.4 1.6 3.6 3.6 3.6s3.6-1.2 3.6-3.6c0 2.4 1.6 3.6 3.6 3.6s3.6-1.2 3.6-3.6c0 2.4 1.6 3.6 3.4 3.6s3.4-1.2 3.4-3.6" fill="#ffffff" />
    <path d="M15.6 39.2v-9.4c0-1 .8-1.8 1.8-1.8h4.2c1 0 1.8.8 1.8 1.8v9.4" fill="#c9966b" />
    <path d="M27.4 28.4h6.6v5.6h-6.6Z" fill="#cfe6f7" strokeWidth={2} />
  </Doodle>
);

/** 집 꾸미기 분류: 벽지. 페인트 롤러 */
export const RollerIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M9.4 9.6h24.4c1.4 0 2.4 1 2.4 2.4v5.2c0 1.4-1 2.4-2.4 2.4H9.4C8 19.6 7 18.6 7 17.2V12c0-1.4 1-2.4 2.4-2.4Z" fill="#f3a6b8" />
    <path d="M36.2 14.6h3.4v8.6L23.6 26v5.4" />
    <path d="M21 31.4h5.2v8.4c0 1.4-1.2 2.6-2.6 2.6s-2.6-1.2-2.6-2.6Z" fill="#c9966b" />
    <path d="M11.6 13.2h8" stroke="#ffffff" strokeWidth={2} />
  </Doodle>
);

/** 상점의 선물하기. 리본을 묶은 선물 상자 */
export const GiftIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M10 22h28v17c0 1.4-1 2.4-2.4 2.4H12.4c-1.4 0-2.4-1-2.4-2.4Z" fill="#f7b2c4" />
    <path d="M8 15.6c0-1.2 1-2.2 2.2-2.2h27.6c1.2 0 2.2 1 2.2 2.2V22H8Z" fill="#f3a6b8" />
    <path d="M24 13.4v28" stroke="#e8695a" strokeWidth={4.4} />
    <path d="M24 13.4v28" strokeWidth={1.4} opacity={0.35} />
    <path d="M24 13c-3-6-11-8.4-11.4-3.4C12.2 13.6 19 13.6 24 13Zm0 0c3-6 11-8.4 11.4-3.4C35.8 13.6 29 13.6 24 13Z" fill="#e8695a" />
  </Doodle>
);

/** 집 꾸미기 분류: 바닥. 체크 타일 */
export const FloorIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M14 14.4h20l7.6 21.2H6.4Z" fill="#ecd6bb" />
    <path d="M24 14.4v21.2M10.4 24.6h27.2" strokeWidth={2} />
    <path d="M14 14.4h10v10.2H10.4ZM24 24.6h13.6l3.6 11H24Z" fill="#d9b893" stroke="none" />
    <path d="M14 14.4h20l7.6 21.2H6.4Z" />
  </Doodle>
);

/** 집 꾸미기 분류: 커튼. 양쪽으로 묶은 커튼 */
export const CurtainIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M6.6 8.4h34.8" strokeWidth={3.2} />
    <path d="M10.2 9.6h27.6v29.4H10.2Z" fill="#cfe6f7" strokeWidth={2} />
    <path d="M9 9.4c6 2 7.4 9.6 6.6 15.6-.8 5.4-3.4 9.6-6.6 14.2Z" fill="#f7b2c4" />
    <path d="M39 9.4c-6 2-7.4 9.6-6.6 15.6.8 5.4 3.4 9.6 6.6 14.2Z" fill="#f7b2c4" />
  </Doodle>
);

/** 집 꾸미기 분류: 가구. 갓을 씌운 스탠드 */
export const LampIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M15.4 22.4 18.6 8.6h10.8l3.2 13.8Z" fill="#f6cf5f" />
    <path d="M24 22.6v14.6" strokeWidth={3} />
    <path d="M16.4 39.6c1.6-2 13.6-2 15.2 0Z" fill="#c9966b" />
    <path d="M20 26.4c2.6 1.2 5.4 1.2 8 0" stroke="#f6cf5f" strokeWidth={2} opacity={0.7} />
  </Doodle>
);

/** 오브제 분류. 튤립을 꽂은 둥근 화병 */
export const VaseIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 24c0-4 0-6.6-.2-9.4M21 24c-1-3.4-2.8-5-5-6.8M27 24c1-3 3-4.6 5.4-6" stroke="#5f9a5c" />
    <path d="M20 13.6c-1-3-.6-5.6 0-7.2l2.2 2.2L24 5.6l1.8 3L28 6.4c.6 1.6 1 4.2 0 7.2-2 1.6-6 1.6-8 0Z" fill="#e8695a" strokeWidth={2.2} />
    <circle cx="14.4" cy="15.8" r="3.4" fill="#f7b2c4" strokeWidth={2.2} />
    <circle cx="34" cy="16" r="3.4" fill="#f6cf5f" strokeWidth={2.2} />
    <path d="M17.6 41.6c-8.8-4-7.2-13 .8-15.6L18 23.4h12l-.4 2.6c8 2.6 9.6 11.6.8 15.6-4 1-8.8 1-12.8 0Z" fill="#8fb4e3" />
    <path d="M15.4 34.6c.2-2 1.4-3.4 3-4.2" stroke="#ffffff" />
  </Doodle>
);

/** 돌보기 통계. 웃는 얼굴을 단 막대 셋과 반짝이 */
export const ChartIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M6.6 40.6c11.6-.8 23.4-.8 35 0" />
    <path d="M10.2 40.2c-.4-4.6-.2-9.4.4-13.6.2-1.4 1-2 2.4-2h3.6c1.4 0 2.2.8 2.2 2.2.4 4.4.4 9 0 13.4" fill="#8fb4e3" />
    <path d="M20.2 40.2c-.6-8.4-.4-16.6.4-23.4.2-1.4 1-2.2 2.4-2.2h3.4c1.4 0 2.2.8 2.4 2.2.6 7 .6 15 0 23.4" fill="#f3a6b8" />
    <path d="M30.2 40.2c-.4-6.4-.2-12.6.4-18.2.2-1.4 1-2.2 2.4-2.2h3.4c1.4 0 2.2.8 2.2 2.2.6 5.8.6 12 .2 18.2" fill="#f6cf5f" />
    <path d="M22.4 24.4c.8.8 2 .8 2.8 0" strokeWidth={1.8} />
    <circle cx="22.4" cy="21.4" r=".9" fill="#2d2b28" stroke="none" />
    <circle cx="25.4" cy="21.4" r=".9" fill="#2d2b28" stroke="none" />
    <path d="M37.6 7.6v5.2M35 10.2h5.2M9.6 11.6v3.6M7.8 13.4h3.6" strokeWidth={2} />
  </Doodle>
);

/** 나가기. 살짝 열린 문과 밖으로 나가는 화살표 */
export const DoorIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M10.6 41.4V8.8c0-.8.6-1.4 1.4-1.4h17.6c.8 0 1.4.6 1.4 1.4v32.6" fill="#fdf3e6" />
    <path d="M10.8 41.2 22.4 37.4V11.8L10.8 7.6Z" fill="#c9966b" />
    <circle cx="19.2" cy="25.2" r="1.4" fill="#2d2b28" stroke="none" />
    <path d="M27.6 24.4h13.2M35.8 19.4l5 5-5 5" strokeWidth={3} />
    <path d="M7.4 41.4h26" />
  </Doodle>
);

/** 구경하기. 커다란 렌즈를 단 분홍 카메라 */
export const CameraIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M16.6 14.8 19 10c.4-.8 1-1.2 1.9-1.2h6.4c.9 0 1.5.4 1.9 1.2l2.4 4.8" fill="#f6cf5f" />
    <path d="M9.4 14.8c9.8-.7 19.6-.7 29.4 0 1.8.1 2.9 1.2 3 3 .5 5.9.5 11.7 0 17.6-.1 1.8-1.2 2.9-3 3-9.8.7-19.6.7-29.4 0-1.8-.1-2.9-1.2-3-3-.5-5.9-.5-11.7 0-17.6.1-1.8 1.2-2.9 3-3Z" fill="#f7b2c4" />
    <circle cx="24.2" cy="26.8" r="8.4" fill="#ffffff" />
    <circle cx="24.2" cy="26.8" r="4.8" fill="#8fb4e3" strokeWidth={2.2} />
    <path d="M22 25.6c.4-1 1.2-1.6 2.2-1.7" stroke="#ffffff" strokeWidth={1.8} />
    <path d="M35.8 20h1.6" strokeWidth={3.2} />
  </Doodle>
);

/** 구경하기에서 나오기. 가운데로 모이는 화살표 둘 */
export const ShrinkIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M39.2 8.8 28.6 19.4M27.8 10.6c-.2 3.2-.1 6.4.2 9.4 3 .3 6.2.4 9.6.2" strokeWidth={3.4} />
    <path d="M8.8 39.2l10.6-10.6M20.2 37.4c.2-3.2.1-6.4-.2-9.4-3-.3-6.2-.4-9.6-.2" strokeWidth={3.4} />
  </Doodle>
);

/** 캐릭터를 가까이 보기. 더하기가 든 돋보기 */
export const NearIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M30.4 30.8 39.6 40" strokeWidth={6.4} />
    <circle cx="20.6" cy="20.8" r="12.8" fill="#cfe6f7" />
    <path d="M20.6 15.2v11.2M15 20.8h11.2" strokeWidth={3.2} />
  </Doodle>
);

/** 방 전체 보기. 빼기가 든 돋보기 */
export const WholeIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M30.4 30.8 39.6 40" strokeWidth={6.4} />
    <circle cx="20.6" cy="20.8" r="12.8" fill="#cfe6f7" />
    <path d="M15 20.8h11.2" strokeWidth={3.2} />
  </Doodle>
);

/** 2D 동그라미 버튼의 바탕. 테두리를 살짝 흔들어 그린다 */
export const DoodleBlob = ({ className, fill = "#ffffff" }: { className?: string; fill?: string }) => (
  <Doodle className={className}>
    <path d="M24 3.6c8.4-.4 16.6 4 19.2 11.6 2.6 7.8.4 17-5.6 22.2-6 5.2-15.8 6.6-23 3.2C7.4 37.2 3.4 29.6 3.8 22 4.2 13.4 9.6 6.2 17 4.4c2.2-.6 4.6-.8 7-.8Z" fill={fill} strokeWidth={2.2} />
  </Doodle>
);

/** 화면 위에 띄우는 동그라미 버튼. 연인 키우기에서는 볼록한 버튼, 지도와 채팅에서는 삐뚤빼뚤한 손그림 버튼이다. fill로 켜진 상태를 칠한다 */
export const DoodleButton = ({ label, fill, className, style, children, ...props }: { label: string; fill?: string } & Omit<ComponentProps<"button">, "type" | "aria-label">) => {
  const isRelief = useIsRelief();
  return (
    <button
      type="button"
      aria-label={label}
      className={cx("relative flex size-12 items-center justify-center", isRelief ? "game-key rounded-full" : "drop-shadow-sm active:scale-90", className)}
      style={isRelief && fill ? ({ ...style, "--key": fill } as ComponentProps<"button">["style"]) : style}
      {...props}
    >
      {!isRelief && <DoodleBlob className="absolute inset-0 size-full" fill={fill} />}
      <span className="relative">{children}</span>
    </button>
  );
};

/** 애정 레벨. 반짝이는 분홍 하트에 초록 잎이 하나 돋아 있다. 잎은 경험치 바 색과 같다 */
export const AffectionIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 40.4c-8.6-5.8-15-11.2-15-18.4 0-4.6 3.2-7.8 7.2-7.8 3.4 0 6.2 2.2 7.8 5.8 1.6-3.6 4.4-5.8 7.8-5.8 4 0 7.2 3.2 7.2 7.8 0 7.2-6.4 12.6-15 18.4Z" fill="#f3a6b8" />
    <path d="M15.4 19.4c-1.2.2-2 1.2-2 2.6" stroke="#ffffff" strokeWidth={2.2} />
    <path d="M24 19.8c-.4-4.4.8-8.6 4-11.6" strokeWidth={2.2} />
    <path d="M27.4 9.2c2.6-3.2 6.8-4 10-2.6-1.4 3.4-5.6 5.4-10 2.6Z" fill="#7cc576" strokeWidth={2} />
    <path d="M40.6 26.6l.8 2 2.2.4-1.6 1.4.4 2.2-1.8-1.1-2 1 .5-2.2-1.6-1.5 2.2-.2Z" fill="#f6cf5f" strokeWidth={1.6} />
    <ellipse cx="17.6" cy="27.6" rx="2.2" ry="1.3" fill="#e8695a" stroke="none" opacity={0.45} />
    <ellipse cx="30.4" cy="27.6" rx="2.2" ry="1.3" fill="#e8695a" stroke="none" opacity={0.45} />
    <path d="M21.4 25.6c1.6 1.4 3.6 1.4 5.2 0" strokeWidth={2} />
  </Doodle>
);

/** 아직 닿지 않은 레벨 보상. 손그림 자물쇠 */
export const PadlockIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M16.4 21.6v-5.2c0-4.6 3.4-8 7.6-8s7.6 3.4 7.6 8v5.2" strokeWidth={3} />
    <path d="M12.6 21.4c7.6-.6 15.2-.6 22.8 0 .8 5.4.8 10.8 0 16.2-7.6.6-15.2.6-22.8 0-.8-5.4-.8-10.8 0-16.2Z" fill="#f6cf5f" />
    <path d="M24 27.4v4.4" strokeWidth={3} />
  </Doodle>
);

/** 실타래. 연인 키우기에서는 YarnIcon과 같은 모양을 부풀려 그리고, 다른 화면에서는 YarnIcon을 그대로 쓴다 */
export const YarnBallIcon = ({ className }: { className?: string }) => (useIsRelief() ? <ReliefYarnBall className={className} /> : <YarnIcon className={className} />);

const ReliefYarnBall = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M32.6 33.4c3 2.4 3.2 5.8 6.6 7 2.2.8 4.2 0 5.2-1.4" stroke="#c93f37" strokeWidth={3.6} />
    <circle cx="22" cy="22" r="17.4" fill="#e2564b" />
    <g stroke="#a62d29" strokeWidth={1.5}>
      <path d="M6.4 16.6c7.4 3.6 20.6 3.2 29.4-3" />
      <path d="M4.8 25.4c8 5 24 4.6 34-4.6" />
      <path d="M9.6 35c6.4-10 17-20.8 26.4-24.2" />
      <path d="M17.4 38.6c2.8-10.6 10-21.8 19.4-26" />
    </g>
    <g stroke="#ff9c8c" strokeWidth={2.1}>
      <path d="M7 14c7 3.4 19.8 3 28-2.8" />
      <path d="M5 22.4c7.8 5 23.6 4.4 33.4-4.6" />
      <path d="M7.8 32.6c6.2-9.8 16.6-20.2 26-23.6" />
      <path d="M14.6 37.6c2.8-10.4 9.8-21.4 19-25.6" />
    </g>
    <path d="M12.2 11.6c1.8-1.6 3.8-2.4 6-2.8" stroke="#ffffff" strokeWidth={2.4} strokeOpacity={0.75} />
  </Doodle>
);

/** 이미 받은 레벨 보상. 동그라미 안의 체크 */
export const ClaimedIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M24 6.4c9.6-.2 17.4 7.4 17.6 17 .2 9.8-7.6 17.8-17.4 18-9.8.2-17.8-7.6-18-17.4-.2-9.8 7.8-17.4 17.8-17.6Z" fill="#7cc576" />
    <path d="M15.6 24.4l6 5.8 11-12" stroke="#ffffff" strokeWidth={3.4} />
  </Doodle>
);

/** 끄적끄적. 줄을 그은 공책 위의 연필 */
export const DiaryIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M9 9.6c0-1.6 1.2-2.8 2.8-2.8h21.4c1.6 0 2.8 1.2 2.8 2.8v28.8c0 1.6-1.2 2.8-2.8 2.8H11.8c-1.6 0-2.8-1.2-2.8-2.8Z" fill="#fff6ec" />
    <path d="M9 9.6c0-1.6 1.2-2.8 2.8-2.8h3.4v34.4h-3.4c-1.6 0-2.8-1.2-2.8-2.8Z" fill="#f3a6b8" />
    <path d="M19.4 15h12M19.4 21.4h10M19.4 27.8h6" strokeWidth={2} opacity={0.4} />
    <path d="M40.2 15.4 44 19.2 28.6 36.4 22.6 38.2 24 32.2Z" fill="#f6cf5f" />
    <path d="M40.2 15.4 44 19.2 41.6 21.8 37.8 18Z" fill="#e8695a" />
    <path d="M24 32.2 28.6 36.4 22.6 38.2Z" fill="#f3d3b0" />
  </Doodle>
);

/** 이용권. 가운데를 뜯어 쓰는 표 */
export const TicketIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M5.4 14.6h37.2v6c-2.2.2-3.6 1.6-3.6 3.4s1.4 3.2 3.6 3.4v6H5.4v-6c2.2-.2 3.6-1.6 3.6-3.4s-1.4-3.2-3.6-3.4Z" fill="#b9a4e6" />
    <path d="M31 15.8v16.4" stroke="#ffffff" strokeWidth={2.2} strokeDasharray="2.6 3.4" />
    <path d="M20 30c-4-2.6-6-4.8-6-7.4 0-2 1.4-3.2 3-3.2 1.4 0 2.4.8 3 2 .6-1.2 1.6-2 3-2 1.6 0 3 1.2 3 3.2 0 2.6-2 4.8-6 7.4Z" fill="#fff6ec" strokeWidth={2} />
  </Doodle>
);

/** 슈퍼 찌르기 초기화권. 콕 찌르는 손가락 */
export const PokeIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M12.4 14.2 8.2 12.6M14.4 8 11.4 4.8M31.4 8 34.4 4.8M33.4 14.2 37.6 12.6" stroke="#e8695a" strokeWidth={3} />
    <path
      d="M19.6 28.2V13.2c0-2 1.5-3.3 3.3-3.3s3.3 1.3 3.3 3.3v8.6c.8-1.4 4.6-1.4 5.2.8.9-1.1 4-.9 4.6 1.2.9-.8 3.6-.3 3.6 2.2v5.6c0 6.4-4.2 10.8-10.6 10.8-4.6 0-7.6-1.8-9.8-5.4l-4.6-7.2c-.9-1.5-.5-3 .7-3.8 1.2-.8 2.7-.4 3.6.7Z"
      fill="#ffe3cf"
    />
    <path d="M26.2 21.8v5M31.4 22.6v4.6M36 23.8v3.8" strokeWidth={1.8} opacity={0.5} />
  </Doodle>
);

/** 상점 기타: 이름 변경권. 구멍에 끈을 꿴 이름표 */
export const TagIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M5.6 24 15.4 13.4h25a2 2 0 0 1 2 2v17.2a2 2 0 0 1-2 2h-25Z" fill="#f6cf5f" />
    <circle cx="15.6" cy="24" r="2.6" fill="#ffffff" />
    <path d="M23.6 20.6h12.4M23.6 27.4h8.4" strokeWidth={2.2} opacity={0.55} />
    <path d="M13.4 22.4c-3.6-4.4-7.6-6-10-4.4" strokeWidth={2} />
  </Doodle>
);

/** 상점 기타: 성별 교환권. 파랑과 분홍 화살표가 서로 꼬리를 문다 */
export const SwapIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M10.6 21.4A13.6 13.6 0 0 1 33.6 13.2" strokeWidth={7} />
    <path d="M10.6 21.4A13.6 13.6 0 0 1 33.6 13.2" stroke="#8fb4e3" strokeWidth={3.6} />
    <path d="M37.6 7.4 38 18.2 27.8 15.4Z" fill="#8fb4e3" />
    <path d="M37.4 26.6A13.6 13.6 0 0 1 14.4 34.8" strokeWidth={7} />
    <path d="M37.4 26.6A13.6 13.6 0 0 1 14.4 34.8" stroke="#f3a6b8" strokeWidth={3.6} />
    <path d="M10.4 40.6 10 29.8l10.2 2.8Z" fill="#f3a6b8" />
  </Doodle>
);

/** 축하 토스트. 터진 폭죽에서 색종이가 날린다 */
export const ConfettiIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M7.4 41.2 16 17.6 30.8 32.4Z" fill="#f6cf5f" />
    <path d="M11.6 30.2l6.6 6.6M14 23.8l10.6 10.6" stroke="#e8695a" strokeWidth={2.4} />
    <path d="M7.4 41.2 16 17.6 30.8 32.4Z" />
    <path d="M22.6 15.6c.4-3.4 2.6-5.6 6-5.2M31.2 24.8c3-1.6 6-1 7.8 1.4" strokeWidth={2.2} />
    <circle cx="34.4" cy="10.4" r="2.2" fill="#8fb4e3" strokeWidth={1.8} />
    <circle cx="40.2" cy="33.4" r="2" fill="#9ccf9a" strokeWidth={1.8} />
    <path d="M38.2 17.4l3.2-1.2 1 3.2-3.2 1.2Z" fill="#f3a6b8" strokeWidth={1.6} />
    <path d="M25.6 6.2l1.4-2.6M41 6.4l-1.8 1.8" strokeWidth={2} />
  </Doodle>
);

/** 외형 분류: 신발. 끈을 묶은 목 있는 운동화 한 켤레 */
export const ShoesIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M19 9.4c2.8-.7 5.4-.7 8 0l1.2 8.4c3.6 1.3 8.8 1.9 12 4.4 1.7 1.3 2.1 3.2 1.8 5.4H19.4c-.9-6-1-12.2-.4-18.2Z" fill="#fff6ec" />
    <path d="M6.6 17.4c3-.7 6-.7 8.8 0l1.4 9c3.8 1.4 9.4 2 12.8 4.6 1.8 1.4 2.2 3.4 1.8 5.6H7.2c-1-6.4-1.1-12.8-.6-19.2Z" fill="#9ccf9a" />
    <path d="M7 35.8h24.6c.3 2.4-.7 4-2.6 4H9.4c-1.7 0-2.5-1.6-2.4-4Z" fill="#ffffff" />
    <path d="M12.6 22.2h3.2M13.4 26.6h3.6M18.6 30.4l2.4-2.6" strokeWidth={2} />
  </Doodle>
);

/** 집 꾸미기 분류: 지금. 창문과 화분이 있는 방 한 칸 */
export const RoomIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M7.6 9.4c10.9-.7 21.9-.7 32.8 0 .7 9.8.7 19.4 0 29.2-10.9.7-21.9.7-32.8 0-.7-9.8-.7-19.4 0-29.2Z" fill="#fde4ea" />
    <path d="M8.6 29h30.8v8.6c-10.2.6-20.6.6-30.8 0Z" fill="#ecd6bb" stroke="none" />
    <path d="M7.4 28.8c11-.4 22.2-.4 33.2 0" strokeWidth={2.2} />
    <path d="M13 14.4h11v9.4H13Z" fill="#cfe6f7" strokeWidth={2.2} />
    <path d="M18.5 14.4v9.4" strokeWidth={1.8} />
    <path d="M32.2 25.6c-.2-3.4-1.6-5.6-4-6.6M32.2 25.6c.2-4 1.6-6.4 4-7.4" stroke="#5f9a5c" />
    <path d="M29 26h6.6l-1 6.2h-4.6Z" fill="#e8a27a" strokeWidth={2.2} />
  </Doodle>
);

/** 돌보기로 돌아가는 화살표 */
export const BackIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M21.4 10.6 9.6 24l11.8 13.4" stroke="currentColor" strokeWidth={4} />
    <path d="M10.6 24c9.4-.5 19-.5 28 .2" stroke="currentColor" strokeWidth={4} />
  </Doodle>
);

/** 한 단계 되돌리기. 왼쪽으로 돌아가는 화살표. 꺼진 버튼에서 같이 흐려지고 어두운 화면에서도 보이게 글자색으로 그린다 */
export const UndoIcon = ({ className }: { className?: string }) => (
  <Doodle className={className}>
    <path d="M18.8 9.6 9.4 18.4l9.6 8.4" stroke="currentColor" strokeWidth={3.8} />
    <path d="M10.6 18.4c6.8-.6 13.8-.8 19.4 1 5.2 1.7 8.4 5.4 8.2 10-.2 5-4.4 8.4-10.4 8.6l-8.4.2" stroke="currentColor" strokeWidth={3.8} />
  </Doodle>
);
