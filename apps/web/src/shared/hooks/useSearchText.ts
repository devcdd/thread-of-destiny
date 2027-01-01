import { useEffect, useState } from "react";

const TYPING_MS = 250;

/** 찾을 말을 적는 칸의 상태. q는 손을 멈춘 뒤에야 바뀌어서, 한글을 조합하는 동안 글자마다 찾지 않는다. submit을 부르면 기다리지 않고 바로 찾는다 */
export const useSearchText = (initial = "") => {
  const [text, setText] = useState(initial);
  const [q, setQ] = useState(initial);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return { text, setText, q, submit: () => setQ(text.trim()) };
};
