import { useState } from "react";
import { BucketEditor } from "@/features/bucket/components/BucketEditor";
import { navigate } from "@/app/router";
import { Button } from "@/shared/ui/ui";

/** 정해진 것을 일정이나 버킷리스트로 옮긴다. 폼에 채워서 열 뿐이고 저장은 폼에서 한다 */
export const SettledActions = ({ questionId, result }: { questionId: string; result: string }) => {
  const [isBucketOpen, setIsBucketOpen] = useState(false);
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2">
      <Button onClick={() => navigate(`/calendar/new?question=${questionId}`)}>일정으로 만들기</Button>
      <Button onClick={() => setIsBucketOpen(true)}>버킷리스트에 담기</Button>
      {isBucketOpen && <BucketEditor item={null} initialTitle={result} onClose={() => setIsBucketOpen(false)} />}
    </div>
  );
};
