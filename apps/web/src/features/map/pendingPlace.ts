import { useState } from "react";

/** 저장하기 전에 먼저 찾아서 고르게 할 말. 적던 말이 없거나, 그 말로 이미 찾아서 보여 줬으면 없다 */
export const placeQueryToAsk = (written: string, searched: string | undefined) => {
  const query = written.trim();
  return query === "" || query === searched ? undefined : query;
};

export interface IPendingPlace {
  /** 저장을 눌러서 대신 찾을 말. 바뀌면 장소 칸이 그 말로 찾는다 */
  searchFor: string | undefined;
  /** 적던 말로 찾아 보여 주고 고르기를 기다리는지 */
  isAsking: boolean;
  onQueryChange: (query: string) => void;
  onSearchedFor: (query: string) => void;
}

/**
 * 장소 칸에 적기만 하고 고르지 않은 말을 들고 있는다. 저장할 때 askBeforeSave가 true면 저장하지 말고 고르기를 기다린다.
 * 찾은 것을 보고도 고르지 않은 채 다시 저장하면 false라 그대로 넘어간다
 */
export const usePendingPlace = () => {
  const [written, setWritten] = useState("");
  const [searchFor, setSearchFor] = useState<string>();
  const [searched, setSearched] = useState<string>();
  const toAsk = placeQueryToAsk(written, searched);
  const field: IPendingPlace = {
    searchFor,
    isAsking: written.trim() !== "" && written.trim() === searchFor,
    onQueryChange: query => {
      setWritten(query);
      // 칸을 닫았다가 다시 열었을 때 지난번에 대신 찾은 말로 또 찾지 않게 한다.
      if (query.trim() === "") {
        setSearchFor(undefined);
        setSearched(undefined);
      }
    },
    onSearchedFor: setSearched,
  };
  return {
    field,
    isWritten: written.trim() !== "",
    askBeforeSave: () => {
      if (toAsk === undefined) return false;
      setSearchFor(toAsk);
      return true;
    },
  };
};
