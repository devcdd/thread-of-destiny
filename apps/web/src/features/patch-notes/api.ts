import { request } from "@/shared/api/client";

export interface IPatchNote {
  /** YYYY-MM-DD */
  day: string;
  items: string[];
}

/** 새것이 앞에 온다. 로그인 없이 읽는다 */
export const getPatchNotes = () => request<IPatchNote[]>("/api/patch-notes");
