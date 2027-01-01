package pet

import (
	"context"
	"math/rand/v2"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 줍도감. 만나기에서 줍고, 낚고, 뽑고, 구경하다가 찾은 것을 커플이 같이 모은다.
// 화면은 어느 장소의 무엇을 썼는지만 보내고 무엇이 나올지는 서버가 뽑는다. 화면이 정하면 보상을 마음대로 받아 갈 수 있다.

const (
	// MeetFindGap 안에 같은 사람이 다시 찾지 못한다. 화면은 이보다 조금 길게 기다렸다가 보낸다.
	MeetFindGap = 1500 * time.Millisecond
	// 한 종류를 다 모은 사람이 마지막 것의 보상에 더해 받는 실타래
	findSetPoints = 150
)

// findTier는 등급이다. percent는 그 등급이 나올 확률이고 points는 커플이 처음 찾았을 때 받는 실타래다.
type findTier struct {
	percent int
	points  int
}

var findTiers = map[string]findTier{
	"common":   {70, 10},
	"uncommon": {25, 30},
	"rare":     {5, 100},
}

var findTierOrder = []string{"common", "uncommon", "rare"}

type findItem struct{ id, tier string }

// findKind는 같은 놀 것에서 나오는 것들이고 줍도감의 한 줄이다.
type findKind struct {
	venue string
	toys  []string
	items []findItem
}

// 이름과 그림은 화면에 있다. apps/web의 features/pet/meet/finds.ts와 차례까지 같아야 하고, finds.test.ts가 이 표를 읽어 견준다.
var findKinds = []findKind{
	{"park", []string{"flowers"}, []findItem{{"daisy", "common"}, {"dandelion", "common"}, {"tulip", "uncommon"}, {"lilyOfValley", "uncommon"}, {"blueRose", "rare"}}},
	{"beach", []string{"shellA", "shellB", "shellC"}, []findItem{{"whiteShell", "common"}, {"pinkShell", "common"}, {"conch", "uncommon"}, {"starfish", "uncommon"}, {"pearlShell", "rare"}}},
	{"market", []string{"claw"}, []findItem{{"bearDoll", "common"}, {"rabbitDoll", "common"}, {"duckDoll", "uncommon"}, {"crownBearDoll", "rare"}}},
	{"fair", []string{"striker"}, []findItem{{"lollipop", "common"}, {"pinwheel", "common"}, {"toyHammer", "uncommon"}, {"trophy", "rare"}}},
	{"blossom", []string{"tree"}, []findItem{{"cherryBlossom", "common"}, {"cherry", "common"}, {"caterpillar", "uncommon"}, {"bluebirdFeather", "rare"}}},
	{"farm", []string{"apple"}, []findItem{{"redApple", "common"}, {"greenApple", "uncommon"}, {"goldenApple", "rare"}}},
	{"forest", []string{"acornA", "acornB", "acornC"}, []findItem{{"acorn", "common"}, {"pinecone", "common"}, {"chestnut", "uncommon"}, {"clover", "rare"}}},
	{"camp", []string{"lantern"}, []findItem{{"moth", "common"}, {"ladybug", "common"}, {"rhinoBeetle", "uncommon"}, {"firefly", "rare"}}},
	{"lake", []string{"fish"}, []findItem{{"crucian", "common"}, {"oldBoot", "common"}, {"carp", "uncommon"}, {"catfish", "uncommon"}, {"goldenCarp", "rare"}}},
	{"lookout", []string{"scope"}, []findItem{{"airplane", "common"}, {"hotAirBalloon", "common"}, {"crescentMoon", "uncommon"}, {"saturn", "uncommon"}, {"ufo", "rare"}}},
	{"snow", []string{"angel"}, []findItem{{"snowflake", "common"}, {"redMitten", "common"}, {"carrot", "uncommon"}, {"iceGem", "rare"}}},
	{"spa", []string{"egg"}, []findItem{{"boiledEgg", "common"}, {"roastedEgg", "common"}, {"softEgg", "uncommon"}, {"heartEgg", "rare"}}},
	{"harbor", []string{"fish"}, []findItem{{"mackerel", "common"}, {"emptyCan", "common"}, {"squid", "uncommon"}, {"octopus", "uncommon"}, {"pufferfish", "rare"}}},
	{"falls", []string{"berryA", "berryB"}, []findItem{{"raspberry", "common"}, {"blueberry", "uncommon"}, {"whiteRaspberry", "rare"}}},
}

func findKindOf(venue, toy string) (findKind, bool) {
	i := slices.IndexFunc(findKinds, func(k findKind) bool { return k.venue == venue && slices.Contains(k.toys, toy) })
	if i < 0 {
		return findKind{}, false
	}
	return findKinds[i], true
}

func (k findKind) ids() []string {
	ids := make([]string, len(k.items))
	for i, item := range k.items {
		ids[i] = item.id
	}
	return ids
}

func (k findKind) pool(tier string) []findItem {
	return slices.DeleteFunc(slices.Clone(k.items), func(item findItem) bool { return item.tier != tier })
}

// pick은 등급을 먼저 뽑고 그 등급 안에서 고르게 하나를 뽑는다. intN은 rand.IntN과 같은 모양이다.
func (k findKind) pick(intN func(n int) int) findItem {
	roll := intN(100)
	for _, tier := range findTierOrder {
		if roll -= findTiers[tier].percent; roll >= 0 {
			continue
		}
		pool := k.pool(tier)
		return pool[intN(len(pool))]
	}
	return k.items[0]
}

type meetFind struct {
	Item  string `json:"item"`
	Count int    `json:"count"`
	// 처음 찾은 사람이 보는 사람인지
	Mine    bool      `json:"mine"`
	FirstAt time.Time `json:"firstAt"`
}

// GET /api/pet/meet/finds — 커플이 만나기에서 찾은 것을 처음 찾은 차례로 준다.
func (a *Service) HandleListMeetFinds(w http.ResponseWriter, r *http.Request) error {
	u := core.CurrentUser(r)
	rows, err := a.DB.Query(r.Context(), `select item, count, first_user_id = $2, first_at from meet_finds where couple_id = $1 order by first_at, item`, u.CoupleID, u.ID)
	if err != nil {
		return err
	}
	finds, err := pgx.CollectRows(rows, pgx.RowToStructByPos[meetFind])
	if err != nil {
		return err
	}
	return httpx.WriteJSON(w, http.StatusOK, map[string]any{"finds": finds})
}

// meetFound는 이번에 찾은 것이다.
type meetFound struct {
	Item  string `json:"item"`
	Count int    `json:"count"`
	// 커플이 처음 찾은 것인지
	IsNew bool `json:"isNew"`
	// 이것으로 한 종류를 다 모았는지
	IsSetDone bool `json:"isSetDone"`
	// 이번에 받은 실타래. 한 종류를 다 모은 보상도 들어 있다.
	Reward int `json:"reward"`
	Points int `json:"points"`
	// 이것으로 센 오늘의 할 일
	Task *taskNews `json:"task,omitempty"`
}

// POST /api/pet/meet/finds — 만나기에서 찾을 수 있는 놀 것을 썼다. 하나를 뽑아 줍도감에 넣고, 처음 찾은 것이면 찾은 사람에게 실타래를 준다. 상대에게 푸시를 보내지 않는다.
func (a *Service) HandleMeetFind(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Venue string `json:"venue"`
		Toy   string `json:"toy"`
	}
	if err := httpx.ReadJSON(r, &body, 1<<10); err != nil {
		return err
	}
	kind, ok := findKindOf(body.Venue, body.Toy)
	if !ok {
		return httpx.Error(http.StatusBadRequest, "여기서는 찾을 수 있는 게 없어요")
	}
	u, now := core.CurrentUser(r), a.Now()
	if wait, ok := a.MeetFindLimiter.Allow(u.ID, now); !ok {
		return httpx.TooManyRequests(wait, "방금 찾았어요. 조금 뒤에 다시 해 주세요")
	}
	intN := a.findIntN
	if intN == nil {
		intN = rand.IntN
	}
	found, err := a.addFind(r.Context(), u, kind, kind.pick(intN), now)
	if err != nil {
		return err
	}
	if found.Reward > 0 {
		// 실타래 수는 처음 찾았을 때만 바뀐다. 낚시할 때마다 상대 화면이 선물을 다시 받지 않게 라우트의 Touches에 넣지 않는다.
		a.Changes.Bump(*u.CoupleID, core.ClientIDOf(r), now, core.AreaGifts, core.AreaPet)
	}
	a.bumpTask(r, u, found.Task, now)
	return httpx.WriteJSON(w, http.StatusOK, found)
}

func (a *Service) addFind(ctx context.Context, u core.User, kind findKind, item findItem, now time.Time) (meetFound, error) {
	found := meetFound{Item: item.id}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return found, err
	}
	defer tx.Rollback(ctx)
	// 둘이 한 종류의 마지막 두 개를 같은 때 찾으면 서로의 것을 못 보고 아무도 다 모은 보상을 받지 못한다.
	if err := lockCouple(ctx, tx, *u.CoupleID); err != nil {
		return found, err
	}
	if err := tx.QueryRow(ctx, `insert into meet_finds (couple_id, item, first_user_id, first_at, last_at) values ($1, $2, $3, $4, $4)
		on conflict (couple_id, item) do update set count = meet_finds.count + 1, last_at = excluded.last_at returning count`,
		u.CoupleID, item.id, u.ID, now).Scan(&found.Count); err != nil {
		return found, err
	}
	if found.Count == 1 {
		found.IsNew = true
		found.Reward = findTiers[item.tier].points
		if err := tx.QueryRow(ctx, `select count(*) = $3 from meet_finds where couple_id = $1 and item = any($2)`, u.CoupleID, kind.ids(), len(kind.items)).Scan(&found.IsSetDone); err != nil {
			return found, err
		}
		if found.IsSetDone {
			found.Reward += findSetPoints
		}
		if _, err := tx.Exec(ctx, `insert into point_grants (user_id, amount, reason, note) values ($1, $2, 'find', $3)`, u.ID, found.Reward, item.id); err != nil {
			return found, err
		}
	}
	if found.Task, err = a.countTask(ctx, tx, u, taskDeed{kind: taskFind, times: 1}, now); err != nil {
		return found, err
	}
	if found.Points, err = core.PointsOf(ctx, tx, u.ID); err != nil {
		return found, err
	}
	return found, tx.Commit(ctx)
}
