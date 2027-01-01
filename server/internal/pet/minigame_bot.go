package pet

import "slices"

// 상대가 만나기에 없을 때 상대 캐릭터가 둘 자리를 고른다. 이길 만하지만 생각 없이 두면 지는 정도로 맞췄다.
// roll은 rand.Float64와 같은 모양이고, 테스트에서 고르는 자리를 정할 때 바꾼다.

const (
	// 한 차례 동안 상대의 줄을 못 보고 지나칠 확률. 늘 막으면 한 줄만 잇는 사람이 이길 길이 없고, 이보다 잦으면 일부러 져 주는 것처럼 보인다.
	botBlink = 0.15
	// 뒤집힌 카드를 외울 확률. 다 외우면 사람이 이기기 어렵고, 반도 못 외우면 찍는 것과 다르지 않다.
	botMemory = 0.6
	// 가장 좋은 자리 점수의 이만큼이 되는 자리는 좋은 자리로 함께 본다. 늘 하나만 고르면 같은 순서로 두어 매번 이길 수 있다.
	botSlack = 0.85
	// 상대 줄을 끊는 값을 내 줄을 늘리는 값에 견준 비율. 같으면 막기만 하느라 판이 늘어진다.
	botGuard = 0.8
)

// botLineWorth는 이어야 하는 칸 묶음에 돌이 몇 개 놓였는지에 매긴 점수다. 짧은 줄 여럿이 긴 줄 하나를 넘지 않게 여덟 배씩 벌린다.
var botLineWorth = [...]float64{1, 8, 64, 512, 4096}

// botMove는 지금 차례인 쪽이 둘 자리를 minigameBoard.play가 받는 번호로 고른다. seen은 외워 둔 카드다.
func botMove(b *minigameBoard, seen map[int]bool, roll func() float64) int {
	switch b.kind {
	case gameCards:
		return botCard(b, seen, roll)
	case gameFour:
		return botLine(b, fourCols, fourRun, fourLandings(b.cells), roll) % fourCols
	case gameRps, gameSame:
		return botPick(pickOptions(b.kind), roll)
	}
	return botLine(b, omokSize, omokRun, omokSpots(b.cells), roll)
}

// botPick은 동시에 고르는 게임에서 아무것이나 고른다. 사람이 먼저 고른 것을 보고 고를 수 없게 판을 받지 않는다.
func botPick(options int, roll func() float64) int {
	return int(roll() * float64(options))
}

// botLine은 spots 가운데 둘 칸을 고른다.
func botLine(b *minigameBoard, cols, run int, spots []int, roll func() float64) int {
	cells := slices.Clone(b.cells)
	me, rival := b.turn, 3-b.turn
	wins := func(who, at int) bool {
		cells[at] = who
		defer func() { cells[at] = 0 }()
		return lineThrough(cells, cols, at, run) != nil
	}
	for _, at := range spots {
		if wins(me, at) {
			return at
		}
	}
	guard := botGuard
	if roll() < botBlink {
		guard = 0
	}
	if guard > 0 {
		for _, at := range spots {
			if wins(rival, at) {
				return at
			}
		}
	}
	if b.kind == gameFour {
		// 돌이 아래부터 쌓여서, 내가 두면 상대가 바로 위에 놓고 이기는 줄이 있다.
		safe := slices.DeleteFunc(slices.Clone(spots), func(at int) bool { return at >= cols && wins(rival, at-cols) })
		if len(safe) > 0 {
			spots = safe
		}
	}
	scores := make([]float64, len(spots))
	for i, at := range spots {
		scores[i] = spotScore(cells, cols, run, at, me, guard)
	}
	best := slices.Max(scores)
	good := []int{}
	for i, at := range spots {
		if scores[i] >= best*botSlack {
			good = append(good, at)
		}
	}
	return pickOne(good, roll)
}

// spotScore는 at을 지나는 칸 묶음마다, 아직 한 사람 것만 놓인 묶음에 점수를 매겨 더한다.
func spotScore(cells []int, cols, run, at, who int, guard float64) float64 {
	rows := len(cells) / cols
	isInside := func(x, y int) bool { return x >= 0 && x < cols && y >= 0 && y < rows }
	score := 0.0
	for _, step := range lineSteps {
		for back := range run {
			x, y := at%cols-back*step[0], at/cols-back*step[1]
			if !isInside(x, y) || !isInside(x+(run-1)*step[0], y+(run-1)*step[1]) {
				continue
			}
			mine, theirs := 0, 0
			for i := range run {
				switch cells[(y+i*step[1])*cols+x+i*step[0]] {
				case 0:
				case who:
					mine++
				default:
					theirs++
				}
			}
			if theirs == 0 {
				score += botLineWorth[mine]
			} else if mine == 0 {
				score += botLineWorth[theirs] * guard
			}
		}
	}
	return score
}

// fourLandings는 줄마다 떨어뜨린 것이 놓일 칸이다.
func fourLandings(cells []int) []int {
	landings := []int{}
	for col := range fourCols {
		for at := len(cells) - fourCols + col; at >= 0; at -= fourCols {
			if cells[at] == 0 {
				landings = append(landings, at)
				break
			}
		}
	}
	return landings
}

// omokSpots는 놓인 돌에서 두 칸 안의 빈칸이다. 빈 판이면 한가운데의 아홉 칸이다.
func omokSpots(cells []int) []int {
	isNear := func(at int) bool {
		for other, who := range cells {
			if who != 0 && abs(other%omokSize-at%omokSize) <= 2 && abs(other/omokSize-at/omokSize) <= 2 {
				return true
			}
		}
		return false
	}
	isEmpty := !slices.ContainsFunc(cells, func(who int) bool { return who != 0 })
	spots := []int{}
	for at, who := range cells {
		isMiddle := abs(at%omokSize-omokSize/2) <= 1 && abs(at/omokSize-omokSize/2) <= 1
		if who == 0 && (isEmpty && isMiddle || isNear(at)) {
			spots = append(spots, at)
		}
	}
	if len(spots) == 0 {
		return emptyCells(cells)
	}
	return spots
}

// botGlance는 방금 뒤집힌 카드를 보고 외우거나 놓친다.
func botGlance(seen map[int]bool, at int, roll func() float64) {
	if roll() < botMemory {
		seen[at] = true
	}
}

// botCard는 외워 둔 카드로 짝을 맞추고, 아는 짝이 없으면 외우지 않은 카드를 뒤집는다.
func botCard(b *minigameBoard, seen map[int]bool, roll func() float64) int {
	first := -1
	if len(b.open) == 1 {
		first = b.open[0]
	}
	hidden := slices.DeleteFunc(emptyCells(b.cells), func(at int) bool { return at == first })
	known := slices.DeleteFunc(slices.Clone(hidden), func(at int) bool { return !seen[at] })
	for i, at := range known {
		if first >= 0 && b.faces[at] == b.faces[first] {
			return at
		}
		if first < 0 && slices.ContainsFunc(known[i+1:], func(other int) bool { return b.faces[other] == b.faces[at] }) {
			return at
		}
	}
	if fresh := slices.DeleteFunc(slices.Clone(hidden), func(at int) bool { return seen[at] }); len(fresh) > 0 {
		return pickOne(fresh, roll)
	}
	return pickOne(hidden, roll)
}

func emptyCells(cells []int) []int {
	empty := []int{}
	for at, who := range cells {
		if who == 0 {
			empty = append(empty, at)
		}
	}
	return empty
}

func pickOne(spots []int, roll func() float64) int {
	return spots[int(roll()*float64(len(spots)))]
}

func abs(v int) int { return max(v, -v) }
