import { useEffect, useMemo, useState } from "react";
import { goUpTo, navigate } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { BucketIcon } from "@/features/bucket/components/BucketIcon";
import { eatenDaysCaption, eatenDaysOf, foodPostPath, formatFoodNo, numberFoods } from "@/features/foods/foods";
import { photosOf } from "@/features/foods/photos";
import { useFoodCategoryOptions, useFoods } from "@/features/foods/queries";
import type { IMe } from "@/shared/api/types";
import { josa } from "@/shared/lib/josa";
import { AddBox } from "@/shared/ui/form";
import { LinkedNote } from "@/shared/ui/LinkedNote";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, CalendarIcon, PinIcon } from "@/shared/ui/ui";
import { FoodCommentComposer, FoodCommentList } from "./FoodComments";
import { FoodFieldDialog } from "./FoodFieldDialog";
import { FoodPhotoSwiper } from "./FoodPhotoSwiper";
import { shownRatingOf } from "@/features/foods/rating";
import { RatingLabel } from "./StarRating";

const LIST_PATH = "/gifts/foods";
const goBack = goBackOr(LIST_PATH);

// 흰 글자가 읽히게 체크 동그라미보다 진한 초록을 쓴다.
const EATEN_BADGE = "rounded-full bg-[#3a7f42] px-2.5 py-0.5 text-[0.8rem] font-bold whitespace-nowrap text-white";

/** 먹은 음식 하나를 게시글처럼 보는 화면. 사진과 메모를 위에, 두 사람의 댓글과 별점을 아래에 둔다 */
export const FoodPost = ({
  id,
  me,
  colors,
  focusCommentId,
}: {
  id: string;
  me: IMe;
  colors: { mine: string; partner: string };
  focusCommentId?: string;
}) => {
  const query = useFoods();
  const items = query.data?.items;
  const food = useMemo(() => items && numberFoods(items).find(each => each.id === id), [items, id]);
  const categoryOptions = useFoodCategoryOptions();
  const [isAddingPhotos, setIsAddingPhotos] = useState(false);
  const isActive = useIsScreenActive();
  const toast = useToast();
  // 알림으로 들어오면 받아 둔 목록이 옛것이라 그 음식이 없을 수 있어서, 이 화면을 연 뒤에 받은 목록에도 없을 때만 지워진 것으로 본다.
  const [openedAt] = useState(() => Date.now());
  const isMissing = items !== undefined && !food && !query.isFetching && !query.isError;
  const isStaleList = query.dataUpdatedAt < openedAt;
  const isGone = isMissing && !isStaleList;
  const { refetch } = query;
  useEffect(() => {
    if (isMissing && isStaleList) void refetch();
  }, [isMissing, isStaleList, refetch]);
  const isUneaten = food !== undefined && food.eatenOn === null;
  useEffect(() => {
    if (!isActive) return;
    if (isGone) {
      toast("지워진 음식이에요");
      goUpTo(LIST_PATH);
    } else if (isUneaten) navigate(`${LIST_PATH}?item=${id}`, { replace: true });
  }, [isActive, isGone, isUneaten, id, toast]);

  const partnerName = me.partner?.nickname ?? "상대";
  const nameOf = (userId: string) => (userId === me.user.id ? { name: me.user.nickname, color: colors.mine } : { name: partnerName, color: colors.partner });
  const times = food ? eatenDaysOf(food).length : 0;
  const badge = <span className={EATEN_BADGE}>{times > 1 ? `${times}번 먹음` : "먹음"}</span>;
  const photos = food ? photosOf(food) : [];
  const rating = food && shownRatingOf(food);
  const categories = food ? categoryOptions.filter(each => food.categories.includes(each.id)).map(each => each.label) : [];
  const { place, bucket } = food ?? {};

  return (
    // 아래에 붙은 댓글 칸만큼 비워서 마지막 댓글이 가리지 않게 한다.
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(8.5rem+env(safe-area-inset-bottom))] sm:px-6">
      <PageHeader end={food?.eatenOn && <Button onClick={() => navigate(`${foodPostPath(id)}/edit`)}>수정하기</Button>}>
        <BackTitle title="먹도감" onBack={goBack} />
      </PageHeader>
      {!food && <LoadState query={query} />}
      {food?.eatenOn && (
        <>
          <article>
            <FoodPhotoSwiper photos={photos} name={food.name} badge={badge} />
            {photos.length === 0 && <AddBox label="사진 넣기" onClick={() => setIsAddingPhotos(true)} />}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 text-[0.8rem] text-muted">
              <span>
                <span className="font-sans tabular-nums">{formatFoodNo(food.no)}</span> {categories.join(", ")}
              </span>
              <span>{food.authorId === me.user.id ? "내가" : josa(partnerName, "이", "가")} 추가함</span>
            </div>
            <div className="mt-1 flex items-start justify-between gap-3">
              <h2 className="min-w-0 text-[1.4rem] leading-tight font-bold break-keep wrap-break-word select-text">
                {food.name}
                {photos.length === 0 && <span className="ml-2 inline-block align-middle leading-normal">{badge}</span>}
              </h2>
              {rating !== undefined && <RatingLabel rating={rating} label="평균 별점" className="shrink-0 pt-0.5 text-[1.1rem]" />}
            </div>
            {food.memo !== "" && <p className="mt-2 leading-relaxed break-keep wrap-break-word whitespace-pre-wrap select-text">{food.memo}</p>}
            <ul className="mt-3 flex flex-col gap-2 text-[0.9rem]">
              <li className="flex items-center gap-2">
                <span className="shrink-0 text-muted [&_svg]:size-4.5">
                  <CalendarIcon />
                </span>
                <span className="min-w-0 break-keep">{eatenDaysCaption(food, me.today)}</span>
              </li>
              {place && (
                <li className="flex items-center gap-2">
                  <PinIcon className="size-4.5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 leading-snug break-keep">
                    {place.label}
                    {place.address && place.address !== place.label && <span className="block text-[0.8rem] text-muted">{place.address}</span>}
                  </span>
                  {!food.mapHidden && (
                    <Button size="sm" aria-label={`${place.label} 지도에서 보기`} onClick={() => navigate(`/settings/map?food=${food.id}`)}>
                      지도
                    </Button>
                  )}
                </li>
              )}
            </ul>
            {bucket && (
              <LinkedNote
                icon={<BucketIcon className="size-[1.15rem]" />}
                kind="버킷리스트"
                name={bucket.title}
                className="mt-3 border border-line"
                onOpen={() => navigate(`/gifts/bucket?item=${bucket.id}`)}
              />
            )}
          </article>
          <FoodCommentList foodId={id} viewerId={me.user.id} nameOf={nameOf} focusId={focusCommentId} />
          <FoodCommentComposer foodId={id} viewerId={me.user.id} />
          {isAddingPhotos && <FoodFieldDialog field="photos" food={food} items={items ?? []} me={me} onClose={() => setIsAddingPhotos(false)} />}
        </>
      )}
    </main>
  );
};
