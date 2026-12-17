package admin

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"thread-of-destiny/server/internal/core"
	"thread-of-destiny/server/internal/httpx"
)

// 패치노트를 코드에서 DB로 옮길 때의 내용. 처음 한 번만 넣고, 그 뒤로는 어드민에서 고친다.
//
//go:embed patch_notes_seed.json
var patchNotesSeed []byte

type patchNote struct {
	Day   string   `json:"day"`
	Items []string `json:"items"`
}

func (a *Service) SeedPatchNotes(ctx context.Context) error {
	var notes []patchNote
	if err := json.Unmarshal(patchNotesSeed, &notes); err != nil {
		return err
	}
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `insert into data_migrations (name) values ('seed-patch-notes') on conflict do nothing`)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	for _, n := range notes {
		if _, err := tx.Exec(ctx, `insert into patch_notes (day, items) values ($1, $2) on conflict do nothing`, n.Day, n.Items); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// GET /api/patch-notes — 로그인 없이 연다. 새것이 앞에 온다.
func (a *Service) HandleListPatchNotes(w http.ResponseWriter, r *http.Request) error {
	rows, err := a.DB.Query(r.Context(), `select day, items from patch_notes order by day desc`)
	if err != nil {
		return err
	}
	notes, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (patchNote, error) {
		var (
			n patchNote
			d time.Time
		)
		err := row.Scan(&d, &n.Items)
		n.Day = core.FormatDay(d)
		return n, err
	})
	if err != nil {
		return err
	}
	if notes == nil {
		notes = []patchNote{}
	}
	return httpx.WriteJSON(w, http.StatusOK, notes)
}

const (
	maxPatchNoteItems     = 60
	maxPatchNoteItemRunes = 300
)

// cleanPatchNoteItems는 빈 줄을 버리고 앞뒤 공백을 지운다.
func cleanPatchNoteItems(items []string) ([]string, error) {
	var out []string
	for _, item := range items {
		item = strings.TrimSpace(item)
		if item == "" {
			continue
		}
		if utf8.RuneCountInString(item) > maxPatchNoteItemRunes {
			return nil, fmt.Errorf("한 줄은 %d자까지 쓸 수 있습니다", maxPatchNoteItemRunes)
		}
		out = append(out, item)
	}
	if len(out) == 0 {
		return nil, errors.New("바뀐 점을 한 줄 이상 적어 주세요")
	}
	if len(out) > maxPatchNoteItems {
		return nil, fmt.Errorf("한 날짜에 %d줄까지 쓸 수 있습니다", maxPatchNoteItems)
	}
	return out, nil
}

// PUT /api/admin/patch-notes/{day} — 그날 패치노트를 새로 쓰거나 통째로 바꾼다.
func (a *Service) HandleAdminPutPatchNote(w http.ResponseWriter, r *http.Request) error {
	d, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	var body struct {
		Items []string `json:"items"`
	}
	if err := httpx.ReadJSON(r, &body, 64<<10); err != nil {
		return err
	}
	items, err := cleanPatchNoteItems(body.Items)
	if err != nil {
		return httpx.BadRequest(err)
	}
	if _, err := a.DB.Exec(r.Context(), `insert into patch_notes (day, items) values ($1, $2)
		on conflict (day) do update set items = excluded.items, updated_at = now()`, d, items); err != nil {
		return err
	}
	a.LogAdminAction(r, "patch-note-save", "", core.FormatDay(d))
	return httpx.WriteJSON(w, http.StatusOK, patchNote{Day: core.FormatDay(d), Items: items})
}

// DELETE /api/admin/patch-notes/{day}
func (a *Service) HandleAdminDeletePatchNote(w http.ResponseWriter, r *http.Request) error {
	d, err := core.ParseDay(r.PathValue("day"))
	if err != nil {
		return httpx.BadRequest(err)
	}
	tag, err := a.DB.Exec(r.Context(), `delete from patch_notes where day = $1`, d)
	if err := httpx.Affected(tag, err, "그날 패치노트가 없습니다"); err != nil {
		return err
	}
	a.LogAdminAction(r, "patch-note-delete", "", core.FormatDay(d))
	return httpx.NoContent(w)
}
