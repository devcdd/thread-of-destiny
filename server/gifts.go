package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// 화면에서는 이 재화를 "실타래"라고 부른다. 코드와 API에서는 points다.
// 끄적끄적을 처음 남긴 날마다 실타래가 쌓인다. 같은 날 글을 지웠다가 다시 써도 그날은 한 번만 쌓인다.
const pointsPerEntry = 100

// 기념일(100일 단위, n주년, 두 사람 생일)에 남긴 글은 피버타임이라 더 받는다.
const pointsPerFeverEntry = 200

// 어드민이 한 번에 주거나 거둘 수 있는 실타래
const maxPointGrant = 100000

// 받은 선물을 쓰면 산 값에 이만큼 곱한 애정 경험치가 보낸 사람 캐릭터에 쌓인다. 내가 키우는 캐릭터가 그 캐릭터라서 레벨 보상도 쓴 사람이 받는다.
const giftXPPerPoint = 2

// 지난 날짜 쓰기 이용권 한 장 값과 한 번에 살 수 있는 장 수
const (
	passPrice     = 500
	passBuyMax    = 10
	passBuyReason = "실타래로 구매"
)

// 받은 선물 목록과 주고받은 기록은 이만큼만 내려 준다.
const giftListMax = 100

type giftItem struct {
	Kind  string `json:"kind"`
	Name  string `json:"name"`
	Price int    `json:"price"`
	// 상점에서 묶어 보여 주는 갈래 이름
	Group string `json:"group"`
	// 받은 사람이 쓸 수 없고 선물함에 간직만 하는 선물
	Keepsake bool `json:"keepsake,omitempty"`
	// 받은 사람이 쓰면 쌓이는 애정 경험치. 간직만 하는 선물은 0이다.
	XP int `json:"xp"`
}

const (
	giftGroupSweet   = "달콤한 간식"
	giftGroupFood    = "과일과 먹거리"
	giftGroupHeart   = "꽃과 마음"
	giftGroupWinter  = "겨울"
	giftGroupSpecial = "특별한 선물"
	giftGroupSky     = "하늘"
)

// giftCatalog는 선물 상점이다. 가격은 서버가 정하고 화면은 이 목록을 받아 순서대로, 갈래별로 묶어 그린다.
// kind는 웹의 그림 파일 이름(assets/gifts/<kind>.svg)과 맞춘다. 그림은 scripts/gifts/generate.py로 만든다.
var giftCatalog = []giftItem{
	{Kind: "candy", Name: "사탕", Price: 300, Group: giftGroupSweet},
	{Kind: "lollipop", Name: "막대사탕", Price: 300, Group: giftGroupSweet},
	{Kind: "pepero", Name: "빼빼로", Price: 300, Group: giftGroupSweet},
	{Kind: "cookie", Name: "쿠키", Price: 350, Group: giftGroupSweet},
	{Kind: "gummy-bear", Name: "젤리 곰", Price: 350, Group: giftGroupSweet},
	{Kind: "cotton-candy", Name: "솜사탕", Price: 350, Group: giftGroupSweet},
	{Kind: "pudding", Name: "푸딩", Price: 350, Group: giftGroupSweet},
	{Kind: "ice-cream", Name: "아이스크림", Price: 350, Group: giftGroupSweet},
	{Kind: "chocolate-bar", Name: "초콜릿", Price: 400, Group: giftGroupSweet},
	{Kind: "donut", Name: "도넛", Price: 400, Group: giftGroupSweet},
	{Kind: "cupcake", Name: "컵케이크", Price: 400, Group: giftGroupSweet},
	{Kind: "macaron", Name: "마카롱", Price: 450, Group: giftGroupSweet},
	{Kind: "heart-chocolate", Name: "하트 초콜릿", Price: 500, Group: giftGroupSweet},
	{Kind: "cake-slice", Name: "조각 케이크", Price: 500, Group: giftGroupSweet},

	{Kind: "strawberry", Name: "딸기", Price: 300, Group: giftGroupFood},
	{Kind: "cherry", Name: "체리", Price: 300, Group: giftGroupFood},
	{Kind: "watermelon", Name: "수박", Price: 300, Group: giftGroupFood},
	{Kind: "onigiri", Name: "주먹밥", Price: 300, Group: giftGroupFood},
	{Kind: "taiyaki", Name: "붕어빵", Price: 300, Group: giftGroupFood},
	{Kind: "coffee", Name: "커피", Price: 400, Group: giftGroupFood},
	{Kind: "bubble-tea", Name: "버블티", Price: 400, Group: giftGroupFood},
	{Kind: "pizza", Name: "피자", Price: 450, Group: giftGroupFood},
	{Kind: "burger", Name: "햄버거", Price: 450, Group: giftGroupFood},

	{Kind: "cherry-blossom", Name: "벚꽃", Price: 400, Group: giftGroupHeart},
	{Kind: "sunflower", Name: "해바라기", Price: 450, Group: giftGroupHeart},
	{Kind: "heart-balloon", Name: "하트 풍선", Price: 450, Group: giftGroupHeart},
	{Kind: "love-letter", Name: "러브레터", Price: 500, Group: giftGroupHeart},
	{Kind: "gift-box", Name: "선물 상자", Price: 600, Group: giftGroupHeart},
	{Kind: "clover", Name: "네잎클로버", Price: 777, Group: giftGroupHeart},

	{Kind: "snowman", Name: "눈사람", Price: 500, Group: giftGroupWinter},
	{Kind: "mitten", Name: "벙어리장갑", Price: 600, Group: giftGroupWinter},
	{Kind: "christmas-tree", Name: "트리", Price: 1225, Group: giftGroupWinter},

	{Kind: "candle", Name: "향초", Price: 700, Group: giftGroupSpecial},
	{Kind: "perfume", Name: "향수", Price: 1000, Group: giftGroupSpecial},
	{Kind: "music-box", Name: "오르골", Price: 1200, Group: giftGroupSpecial},
	{Kind: "ring", Name: "반지", Price: 10000, Group: giftGroupSpecial},

	{Kind: "rainbow", Name: "무지개", Price: 2000, Group: giftGroupSky},
	{Kind: "moon", Name: "초승달", Price: 20000, Group: giftGroupSky},
	{Kind: "star", Name: "작은 별", Price: 99999, Group: giftGroupSky, Keepsake: true},
}

func init() {
	for i := range giftCatalog {
		giftCatalog[i].XP = giftUseXP(giftCatalog[i].Kind, giftCatalog[i].Price)
	}
}

// giftUseXP는 kind 선물(산 값 price)을 쓰면 쌓이는 애정 경험치다. 상점에서 뺀 선물도 산 값으로 센다.
func giftUseXP(kind string, price int) int {
	if item, ok := findGift(kind); ok && item.Keepsake {
		return 0
	}
	return price * giftXPPerPoint
}

func findGift(kind string) (giftItem, bool) {
	for _, item := range giftCatalog {
		if item.Kind == kind {
			return item, true
		}
	}
	return giftItem{}, false
}

// giftMessage는 받는 사람의 푸시와 웹 팝업이 같이 쓰는 문장이다. 이름 뒤 조사는 "님이"로 고정해서 받침을 따지지 않는다.
func giftMessage(name, giftName string) string {
	return name + "님이 " + giftName + " 선물을 보냈어요"
}

type gift struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
	// 상점의 이름. 상점에서 뺀 선물이면 "선물"이다.
	Name      string    `json:"name"`
	FromMe    bool      `json:"fromMe"`
	CreatedAt time.Time `json:"createdAt"`
	// 주고받은 날(한국 날짜). 캘린더가 이 날 칸에 선물 그림을 넣는다.
	Day    string     `json:"day"`
	SeenAt *time.Time `json:"seenAt"`
	// 받은 사람이 썼는지. 예전에 실타래로 바꾼 선물도 쓴 것으로 친다. 보낸 사람이 보는 목록에서는 늘 false다.
	Used bool `json:"used"`
	// 받은 사람이 지금 쓰면 쌓이는 애정 경험치. 쓸 수 없으면(보낸 선물, 이미 쓴 선물, 간직만 하는 선물) 0이다.
	UseXP int `json:"useXp"`
	// 쓸 수 없고 간직만 하는 선물인지
	Keepsake bool `json:"keepsake,omitempty"`
}

// giftCols는 scanGift가 읽는 칸이다. $1은 보는 사람이고, 쓴 여부는 받은 사람에게만 보여 준다.
const giftCols = `id::text, kind, from_user_id = $1, created_at, seen_at, (exchanged_at is not null and to_user_id = $1), price`

func scanGift(row pgx.CollectableRow) (gift, error) {
	var (
		g     gift
		price int
	)
	if err := row.Scan(&g.ID, &g.Kind, &g.FromMe, &g.CreatedAt, &g.SeenAt, &g.Used, &price); err != nil {
		return g, err
	}
	if !g.FromMe && !g.Used {
		g.UseXP = giftUseXP(g.Kind, price)
	}
	g.Day = formatDay(dayOf(g.CreatedAt))
	g.Name = "선물"
	if item, ok := findGift(g.Kind); ok {
		g.Name = item.Name
		g.Keepsake = item.Keepsake
	}
	return g, nil
}

// queryer는 트랜잭션 안팎에서 같은 조회를 쓰려고 둔다.
type queryer interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// pointsOf는 지금 쓸 수 있는 실타래다. 쌓이거나 빠진 실타래에서 보낸 선물 값과 연인 키우기 옷값을 뺀다.
func pointsOf(ctx context.Context, q queryer, userID string) (int, error) {
	var points int
	err := q.QueryRow(ctx, `select
		coalesce((select sum(amount) from point_grants where user_id = $1), 0)::int
		- coalesce((select sum(price) from gifts where from_user_id = $1), 0)::int
		- coalesce((select sum(price) from character_items where bought_by = $1), 0)::int
		- coalesce((select sum(price) from pet_gender_swaps where bought_by = $1), 0)::int
		- coalesce((select sum(price) from pet_renames where renamed_by = $1), 0)::int`, userID).Scan(&points)
	return points, err
}

// feverOf는 그날이 기념일이면 그 기념일을 돌려준다. 사귄 날 기념일(1일, 100일 단위, n주년)이 생일보다 앞이다.
func feverOf(startedOn day, birthdays []birthdayOf, target day) *anniversary {
	list := mergeAnniversaries(anniversariesBetween(startedOn, target, target), birthdaysBetween(birthdays, target, target))
	if len(list) == 0 {
		return nil
	}
	return &list[0]
}

// entryPoints는 그날 처음 남긴 글로 받을 실타래다.
func entryPoints(fever *anniversary) int {
	if fever != nil {
		return pointsPerFeverEntry
	}
	return pointsPerEntry
}

// grantEntryPoints는 그날 처음 남긴 글이면 amount만큼 쌓고 쌓은 양을 돌려준다. 이미 받은 날이면 0이다.
func grantEntryPoints(ctx context.Context, tx pgx.Tx, userID string, target day, amount int) (int, error) {
	tag, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, day) values ($1, $2, 'entry', $3)
		on conflict (user_id, day) where reason = 'entry' do nothing`, userID, amount, target)
	if err != nil {
		return 0, err
	}
	if tag.RowsAffected() == 0 {
		return 0, nil
	}
	return amount, nil
}

// feverToday는 오늘이 이 커플의 기념일인지 본다. 사귄 날이 없으면 nil이다.
func (a *app) feverToday(ctx context.Context, coupleID string) (*anniversary, error) {
	var startedOn time.Time
	if err := a.db.QueryRow(ctx, `select started_on from couples where id = $1`, coupleID).Scan(&startedOn); err != nil {
		return nil, err
	}
	birthdays, err := a.coupleBirthdays(ctx, coupleID)
	if err != nil {
		return nil, err
	}
	return feverOf(startedOn, birthdays, dayOf(a.now())), nil
}

func (a *app) partnerID(ctx context.Context, q queryer, u user) (string, error) {
	var id string
	err := q.QueryRow(ctx, `select id::text from users where couple_id = $1 and id <> $2`, *u.CoupleID, u.ID).Scan(&id)
	return id, err
}

// GET /api/gifts — 내 실타래, 선물 상점, 두 사람이 주고받은 선물(최근 것부터).
func (a *app) handleListGifts(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	points, err := pointsOf(ctx, a.db, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	partner, err := a.partnerID(ctx, a.db, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	rows, err := a.db.Query(ctx, `select `+giftCols+` from gifts
		where (from_user_id = $1 and to_user_id = $2) or (from_user_id = $2 and to_user_id = $1)
		order by created_at desc limit $3`, u.ID, partner, giftListMax)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	gifts, err := pgx.CollectRows(rows, scanGift)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var myCharacter, partnerCharacter json.RawMessage
	if err := a.db.QueryRow(ctx, `select (select character from users where id = $1), (select character from users where id = $2)`,
		u.ID, partner).Scan(&myCharacter, &partnerCharacter); err != nil {
		a.internalError(w, r, err)
		return
	}
	fever, err := a.feverToday(ctx, *u.CoupleID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	var feverTitle *string
	if fever != nil {
		feverTitle = &fever.Title
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"points":         points,
		"pointsPerEntry": pointsPerEntry,
		"pointsPerFever": pointsPerFeverEntry,
		"passPrice":      passPrice,
		// 오늘이 기념일이면 그 이름(예: 300일, 1주년, 도윤 생일). 화면이 피버타임을 알린다.
		"feverToday": feverTitle,
		"catalog":    giftCatalog,
		"gifts":      gifts,
		// 연인 키우기 캐릭터의 파츠 조합. 아직 고르지 않았으면 null이다.
		"characters": map[string]json.RawMessage{"mine": myCharacter, "partner": partnerCharacter},
	})
}

// POST /api/gifts — 실타래로 선물을 사서 상대에게 보낸다. delivered는 상대 기기에 푸시를 보냈는지다.
func (a *app) handleSendGift(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Kind string `json:"kind"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	item, ok := findGift(body.Kind)
	if !ok {
		writeError(w, http.StatusBadRequest, "모르는 선물입니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 두 번 눌러 같은 실타래를 겹쳐 쓰지 않게 사용자 행을 잠그고 남은 포인트를 센다.
	if _, err := tx.Exec(ctx, `select 1 from users where id = $1 for update`, u.ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if points < item.Price {
		writeError(w, http.StatusConflict, "실타래가 모자라요. 끄적끄적을 남기면 실타래가 쌓여요")
		return
	}
	partner, err := a.partnerID(ctx, tx, u)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, "선물을 받을 상대가 없습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	g := gift{Kind: item.Kind, Name: item.Name, FromMe: true, Keepsake: item.Keepsake}
	if err := tx.QueryRow(ctx, `insert into gifts (from_user_id, to_user_id, kind, price) values ($1, $2, $3, $4) returning id::text, created_at`,
		u.ID, partner, item.Kind, item.Price).Scan(&g.ID, &g.CreatedAt); err != nil {
		a.internalError(w, r, err)
		return
	}
	g.Day = formatDay(dayOf(g.CreatedAt))
	var devices int
	if err := tx.QueryRow(ctx, `select count(*) from device_tokens d join users p on p.id = d.user_id
		where p.id = $1 and not ($2 = any(p.push_muted))
			and not exists (select 1 from users s where s.id = $3 and s.quiet_mode)`, partner, pushGift, u.ID).Scan(&devices); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	a.notifyPartner(u, pushNote{Kind: pushGift, Body: giftMessage(u.Nickname, item.Name) + " 💝", Path: "/gifts", Thread: "gift"})
	writeJSON(w, http.StatusOK, map[string]any{
		"points":    points - item.Price,
		"gift":      g,
		"delivered": a.apns != nil && devices > 0,
	})
}

// pointGift는 관리자가 준 실타래 한 번이다. 받은 사람 화면이 팝업으로 알린다.
type pointGift struct {
	ID        string    `json:"id"`
	Amount    int       `json:"amount"`
	Note      string    `json:"note"`
	CreatedAt time.Time `json:"createdAt"`
}

// GET /api/gifts/unseen — 받았지만 아직 화면에서 열어 보지 않은 선물과 관리자가 준 실타래. 웹은 앱을 열 때와 그 뒤로 가끔 보고 팝업을 띄운다.
func (a *app) handleUnseenGifts(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	partner, err := a.partnerID(ctx, a.db, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	rows, err := a.db.Query(ctx, `select `+giftCols+` from gifts
		where to_user_id = $1 and from_user_id = $2 and seen_at is null and exchanged_at is null order by created_at limit 20`, u.ID, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	gifts, err := pgx.CollectRows(rows, scanGift)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 거둔 실타래(음수)는 알리지 않는다.
	rows, err = a.db.Query(ctx, `select id::text, amount, coalesce(note, ''), created_at from point_grants
		where user_id = $1 and reason = 'admin' and amount > 0 and seen_at is null order by created_at limit 20`, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	grants, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (pointGift, error) {
		var g pointGift
		return g, row.Scan(&g.ID, &g.Amount, &g.Note, &g.CreatedAt)
	})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	rows, err = a.db.Query(ctx, `select id::text, item, created_at from pet_item_gifts
		where to_user_id = $1 and from_user_id = $2 and seen_at is null order by created_at limit 20`, u.ID, partner)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	petGifts, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (petItemGift, error) {
		var g petItemGift
		return g, row.Scan(&g.ID, &g.Item, &g.CreatedAt)
	})
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"gifts": gifts, "grants": grants, "petGifts": petGifts})
}

// POST /api/gifts/seen — 받은 선물(ids), 관리자가 준 실타래(grantIds), 연인 키우기 선물(petGiftIds)을 열어 봤다고 적는다.
// 셋 다 비어 있으면 받은 선물을 모두 열어 본 것으로 둔다.
func (a *app) handleSeenGifts(w http.ResponseWriter, r *http.Request) {
	var body struct {
		IDs        []string `json:"ids"`
		GrantIDs   []string `json:"grantIds"`
		PetGiftIDs []string `json:"petGiftIds"`
	}
	if err := readJSON(r, &body, 8<<10); err != nil || len(body.IDs) > 50 || len(body.GrantIDs) > 50 || len(body.PetGiftIDs) > 50 {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	var err error
	switch {
	case len(body.IDs) == 0 && len(body.GrantIDs) == 0 && len(body.PetGiftIDs) == 0:
		_, err = a.db.Exec(ctx, `update gifts set seen_at = now() where to_user_id = $1 and seen_at is null`, u.ID)
	case len(body.IDs) > 0:
		_, err = a.db.Exec(ctx, `update gifts set seen_at = now() where to_user_id = $1 and seen_at is null and id::text = any($2)`, u.ID, body.IDs)
	}
	if err == nil && len(body.GrantIDs) > 0 {
		_, err = a.db.Exec(ctx, `update point_grants set seen_at = now() where user_id = $1 and seen_at is null and id::text = any($2)`, u.ID, body.GrantIDs)
	}
	if err == nil && len(body.PetGiftIDs) > 0 {
		_, err = a.db.Exec(ctx, `update pet_item_gifts set seen_at = now() where to_user_id = $1 and seen_at is null and id::text = any($2)`, u.ID, body.PetGiftIDs)
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// checkPointGrant는 어드민이 주거나 거둘 실타래 수와 사유를 확인한다.
func checkPointGrant(amount int, reason string) (string, error) {
	if amount == 0 || amount > maxPointGrant || amount < -maxPointGrant {
		return "", fmt.Errorf("실타래는 한 번에 -%d개부터 %d개까지, 0개가 아니게 주세요", maxPointGrant, maxPointGrant)
	}
	cleaned, err := cleanBody(reason, maxGrantReasonRunes)
	if err != nil {
		return "", errors.New("사유는 " + err.Error())
	}
	return cleaned, nil
}

// POST /api/admin/users/{id}/points — 한 사람에게 실타래를 amount개 준다. 음수면 거두고, 남은 실타래보다 많이 거두지는 않는다.
func (a *app) handleAdminGrantPoints(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Amount int    `json:"amount"`
		Reason string `json:"reason"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil {
		writeError(w, http.StatusBadRequest, "요청을 읽지 못했습니다")
		return
	}
	reason, err := checkPointGrant(body.Amount, body.Reason)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	id := r.PathValue("id")
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	var userID string
	err = tx.QueryRow(ctx, `select id::text from users where id::text = $1 for update`, id).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "사용자를 찾지 못했습니다")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, userID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if points+body.Amount < 0 {
		writeError(w, http.StatusConflict, fmt.Sprintf("남은 실타래(%d개)보다 많이 거둘 수 없습니다", points))
		return
	}
	if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, note, granted_by) values ($1, $2, 'admin', $3, $4)`,
		userID, body.Amount, reason, currentUser(r).ID); err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	a.logAdminAction(r, "points", userID, fmt.Sprintf("실타래 %+d개 · %s", body.Amount, reason))
	a.touchUser(ctx, userID, areaGifts)
	if body.Amount > 0 {
		a.notifyFromOperator([]string{userID}, pushNote{Kind: pushGrant, Title: reason, Body: pointsGrantMessage(body.Amount), Path: "/gifts", Thread: "grant"})
	}
	writeJSON(w, http.StatusOK, map[string]int{"points": points + body.Amount})
}

// 선물함에 한 번에 내려 주는 받은 선물 수
const receivedGiftsMax = 500

// GET /api/gifts/received — 지금 상대에게 받은 선물 가운데 쓰지 않은 것을 모두(최근 것부터). 선물함이 종류별로 모아 보여 준다.
func (a *app) handleReceivedGifts(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	partner, err := a.partnerID(ctx, a.db, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	rows, err := a.db.Query(ctx, `select `+giftCols+` from gifts
		where to_user_id = $1 and from_user_id = $2 and exchanged_at is null order by created_at desc limit $3`, u.ID, partner, receivedGiftsMax)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	gifts, err := pgx.CollectRows(rows, scanGift)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"gifts": gifts})
}

// giftsBetween은 두 사람이 from과 to 사이(한국 날짜, 둘 다 포함)에 주고받은 선물이다. 캘린더가 날짜 칸에 그림을 넣는다.
func (a *app) giftsBetween(ctx context.Context, u user, from, to day) ([]gift, error) {
	partner, err := a.partnerID(ctx, a.db, u)
	if errors.Is(err, pgx.ErrNoRows) {
		return []gift{}, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := a.db.Query(ctx, `select `+giftCols+` from gifts
		where ((from_user_id = $1 and to_user_id = $2) or (from_user_id = $2 and to_user_id = $1))
			and (created_at at time zone 'Asia/Seoul')::date between $3 and $4
		order by created_at`, u.ID, partner, from, to)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanGift)
}

// POST /api/gifts/{id}/use — 받은 선물을 써서 내가 키우는 상대 캐릭터에 애정 경험치를 쌓는다. 보낸 사람에게는 알리지 않는다.
func (a *app) handleUseGift(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := currentUser(r)
	id := r.PathValue("id")
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	partner, err := a.partnerID(ctx, tx, u)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	// 두 번 눌러도 한 번만 쌓이게 선물 행을 잠그고 아직 쓰지 않았는지 본다.
	var (
		kind  string
		price int
	)
	err = tx.QueryRow(ctx, `select kind, price from gifts
		where id::text = $1 and to_user_id = $2 and from_user_id = $3 and exchanged_at is null for update`, id, u.ID, partner).Scan(&kind, &price)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, "쓸 수 있는 선물이 아니에요. 이미 쓴 선물일 수 있어요")
		return
	}
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	xp := giftUseXP(kind, price)
	if xp == 0 {
		writeError(w, http.StatusConflict, "이 선물은 쓸 수 없어요. 선물함에 간직해 둬요")
		return
	}
	// 열어 보지 않은 선물이면 열어 본 것으로도 둔다.
	if _, err := tx.Exec(ctx, `update gifts set exchanged_at = now(), seen_at = coalesce(seen_at, now()), xp = $2 where id::text = $1`, id, xp); err != nil {
		a.internalError(w, r, err)
		return
	}
	affection, err := petAffectionOf(ctx, tx, partner, true)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"xp": xp, "affection": affection})
}

// POST /api/passes/buy — 실타래로 지난 날짜 쓰기 이용권을 count장 산다.
func (a *app) handleBuyPasses(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Count int `json:"count"`
	}
	if err := readJSON(r, &body, 1<<10); err != nil || body.Count < 1 || body.Count > passBuyMax {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("이용권은 한 번에 1장부터 %d장까지 살 수 있어요", passBuyMax))
		return
	}
	ctx := r.Context()
	u := currentUser(r)
	tx, err := a.db.Begin(ctx)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)
	// 두 번 눌러 같은 실타래를 겹쳐 쓰지 않게 사용자 행을 잠근다.
	var startedOn time.Time
	if err := tx.QueryRow(ctx, `select c.started_on from users u join couples c on c.id = u.couple_id where u.id = $1 for update of u`, u.ID).
		Scan(&startedOn); err != nil {
		a.internalError(w, r, err)
		return
	}
	points, err := pointsOf(ctx, tx, u.ID)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	cost := passPrice * body.Count
	if points < cost {
		writeError(w, http.StatusConflict, "실타래가 모자라요. 끄적끄적을 남기면 실타래가 쌓여요")
		return
	}
	if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, note) values ($1, $2, 'pass', $3)`,
		u.ID, -cost, fmt.Sprintf("이용권 %d장", body.Count)); err != nil {
		a.internalError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `insert into pass_grants (user_id, amount, reason) values ($1, $2, $3)`, u.ID, body.Count, passBuyReason); err != nil {
		a.internalError(w, r, err)
		return
	}
	passes, err := a.passesOf(ctx, tx, u.ID, startedOn)
	if err != nil {
		a.internalError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		a.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"points": points - cost, "passes": passes})
}
