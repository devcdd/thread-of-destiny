package geo

import (
	"context"
	"fmt"
	"log"
	"sync"
	"time"

	"thread-of-destiny/server/internal/core"
)

const (
	// 깃발을 꽂고 이만큼 더 꽂지 않으면 그동안 꽂은 깃발을 알림 하나로 보낸다.
	flagPushQuiet = time.Minute
	// 계속 꽂아도 첫 깃발에서 이만큼 지나면 보낸다.
	flagPushMaxWait = 5 * time.Minute
)

// flagBatch는 한 사람이 아직 상대에게 알리지 않은 깃발들이다.
type flagBatch struct {
	from  core.User
	ids   []string
	first time.Time
	timer *time.Timer
}

// flagPushes는 깃발을 연달아 꽂을 때 상대에게 알림이 여러 번 가지 않게 사람마다 모아 둔다.
// 서버가 다시 켜지면 모아 둔 것은 보내지 못하고 사라진다. 깃발은 지도에 남아서 그 알림만 빠진다.
type flagPushes struct {
	mu      sync.Mutex
	pending map[string]*flagBatch
	// 테스트가 기다리는 시간을 줄이려고 바꾼다. 0이면 위 상수를 쓴다.
	quiet, maxWait time.Duration
}

// add는 from이 꽂은 깃발을 모으고, 조용한 때가 오면 send로 모은 깃발을 넘긴다.
func (p *flagPushes) add(from core.User, flagID string, now time.Time, send func(from core.User, ids []string)) {
	quiet, maxWait := p.quiet, p.maxWait
	if quiet == 0 {
		quiet, maxWait = flagPushQuiet, flagPushMaxWait
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pending == nil {
		p.pending = map[string]*flagBatch{}
	}
	batch := p.pending[from.ID]
	if batch == nil {
		batch = &flagBatch{first: now}
		p.pending[from.ID] = batch
	} else {
		batch.timer.Stop()
	}
	batch.from = from
	batch.ids = append(batch.ids, flagID)
	wait := min(quiet, batch.first.Add(maxWait).Sub(now))
	batch.timer = time.AfterFunc(max(wait, 0), func() {
		p.mu.Lock()
		// 타이머를 멈추기 직전에 이미 울렸으면 새 묶음이 자리를 차지하고 있어서 그대로 둔다.
		if p.pending[from.ID] != batch {
			p.mu.Unlock()
			return
		}
		delete(p.pending, from.ID)
		ids := batch.ids
		p.mu.Unlock()
		send(batch.from, ids)
	})
}

// flagPushNote는 아직 뽑지 않은 깃발 이름들로 알림을 만든다. 다 뽑았으면 false다.
// 누르면 지도가 마지막으로 꽂은 깃발로 간다.
func flagPushNote(from core.User, names []string, lastID string) (core.PushNote, bool) {
	if len(names) == 0 {
		return core.PushNote{}, false
	}
	body := names[len(names)-1]
	if len(names) > 1 {
		body = fmt.Sprintf("%s 외 %d곳", body, len(names)-1)
	}
	return core.PushNote{Kind: core.PushFlag, Title: from.Nickname + "님이 지도에 깃발을 꽂았어요", Body: core.Clip(body), Path: "/settings/map?flag=" + lastID, Thread: "flag"}, true
}

// sendFlagPush는 모아 둔 깃발 중 아직 남은 것을 꽂은 순서대로 찾아 상대에게 알린다.
func (a *Service) sendFlagPush(from core.User, ids []string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	rows, err := a.DB.Query(ctx, `select id::text, name from map_flags where id::text = any($1) and couple_id = $2 order by created_at, id`, ids, from.CoupleID)
	if err != nil {
		log.Printf("flag push: %v", err)
		return
	}
	var names []string
	var lastID string
	for rows.Next() {
		var id, name string
		if rows.Scan(&id, &name) == nil {
			names = append(names, name)
			lastID = id
		}
	}
	rows.Close()
	if note, ok := flagPushNote(from, names, lastID); ok {
		a.NotifyPartner(from, note)
	}
}
