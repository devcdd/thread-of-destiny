import type { MouseEvent } from "react";
import { navigate } from "@/app/router";
import { POLICY_LINKS } from "@/shared/lib/links";
import { cx, TAP_AREA_ROW } from "@/shared/ui/ui";

type TPolicyPath = (typeof POLICY_LINKS)[number]["path"];

/** 정책 화면으로 가는 글자 링크. 정책 화면은 로그인하지 않아도 열려서 로그인과 온보딩 화면에서도 쓴다 */
export const PolicyLink = ({ path, className }: { path: TPolicyPath; className?: string }) => (
  <a
    href={path}
    onClick={(event: MouseEvent) => {
      event.preventDefault();
      navigate(path);
    }}
    className={cx("hover:text-ink", TAP_AREA_ROW, className)}
  >
    {POLICY_LINKS.find(link => link.path === path)?.label ?? path}
  </a>
);
