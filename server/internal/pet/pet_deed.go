package pet

import (
	"context"
	"log"
)

// 배지의 진행도 가운데 다른 표에 남지 않는 것을 pet_deeds에 센다. 배지가 생긴 뒤에 한 것부터 센다.

const (
	deedGame = "game"
	deedWin  = "win"
	// 뒤에 장소가 붙는다.
	deedVenue = "venue:"
)

// addDeeds는 userID가 kinds를 한 번씩 더 했다고 적는다. 놀이는 이미 끝났고 배지의 수일 뿐이라, 적지 못해도 하던 요청을 실패시키지 않는다.
func (a *Service) addDeeds(ctx context.Context, userID string, kinds ...string) {
	save := a.saveDeeds
	if save == nil {
		save = a.insertDeeds
	}
	if err := save(ctx, userID, kinds); err != nil {
		log.Printf("pet deeds: %v", err)
	}
}

func (a *Service) insertDeeds(ctx context.Context, userID string, kinds []string) error {
	_, err := a.DB.Exec(ctx, `insert into pet_deeds (user_id, kind) select $1, unnest($2::text[]) on conflict (user_id, kind) do update set count = pet_deeds.count + 1`, userID, kinds)
	return err
}

// countGame은 userID가 끝까지 한 판을 센다. game은 마지막 수를 둔 사람(moverID)이 보는 판이다.
func (a *Service) countGame(ctx context.Context, userID, moverID string, game *minigameState) {
	kinds := []string{deedGame}
	if game.Winner != 0 && (game.Winner == game.Me) == (userID == moverID) {
		kinds = append(kinds, deedWin)
	}
	a.addDeeds(ctx, userID, kinds...)
}

// isOutdoorVenue는 누가 봐도 같은 바깥 장소인지다. 두 집은 보는 사람에 따라 이름이 뒤집히고, 우리 방은 집 안이다.
func isOutdoorVenue(venue string) bool {
	return flipVenue(venue) == venue && venue != "ourRoom"
}

// countVisit은 userID가 만나기에서 바깥 장소에 들어선 것을 센다.
func (a *Service) countVisit(ctx context.Context, userID, venue string) {
	if isOutdoorVenue(venue) {
		a.addDeeds(ctx, userID, deedVenue+venue)
	}
}
