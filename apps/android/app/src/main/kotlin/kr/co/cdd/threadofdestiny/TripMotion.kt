package kr.co.cdd.threadofdestiny

import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min

/** 지도 SDK에 시킨 이동 한 번을 실 위의 몫으로 적은 것. SDK는 메르카토르 평면에서 곧게 옮겨서 몫이 시간에 비례해 바뀐다. 시각은 초다 */
class Glide(val from: Geo, val to: Geo, val start: Double, val startTime: Double, val target: Double, val end: Double) {
    fun ratioAt(time: Double) = if (end <= startTime) target else start + (target - start) * ((time - startTime) / (end - startTime)).coerceIn(0.0, 1.0)

    fun positionAt(time: Double) = from.along(to, ratioAt(time))
}

sealed interface GlidePlan {
    /** 걸어 둔 이동이 아직 맞다 */
    data object Keep : GlidePlan

    /** 제자리로 바로 옮긴다. resumes면 옮긴 뒤 곧 다시 출발시킨다 */
    class Jump(val glide: Glide, val resumes: Boolean) : GlidePlan

    /** 이미 서 있어서 적어 두기만 한다 */
    class Rest(val glide: Glide) : GlidePlan

    class Go(val glide: Glide) : GlidePlan
}

/**
 * 웹이 알려 준 찾아가기 하나의 움직임. velocity는 1초에 실을 따라 가는 몫이고 hold초 동안 맞다. 그다음 빠르기를 알면 next에 있다.
 * elapsed와 seconds는 웹이 이 값을 계산한 때부터 잰 초다
 */
class TripMotion(val from: Geo, val to: Geo, private val ratio: Double, private val velocity: Double, val hold: Double, val next: Leg?) {
    class Leg(val velocity: Double, val hold: Double)

    /** 다음 빠르기를 알면 그 구간 끝까지 이어 가고, 모르면 빠르기가 바뀌는 때에서 다음 소식을 기다린다 */
    fun ratioAfter(seconds: Double): Double {
        var moved = velocity * min(seconds, hold)
        if (next != null && seconds > hold) moved += next.velocity * min(seconds - hold, next.hold)
        return (ratio + moved).coerceIn(0.0, 1.0)
    }

    fun positionAfter(seconds: Double) = positionAt(ratioAfter(seconds))

    fun positionAt(ratio: Double) = from.along(to, ratio)

    fun velocityAt(elapsed: Double) = if (next != null && elapsed >= hold) next.velocity else velocity

    /** 지금 구간의 빠르기로 미리 옮겨 둘 끝. elapsed에서 GLIDE_AHEAD만큼 앞서되, 구간이 끝나는 때와 실의 끝을 넘지 않는다 */
    fun glideEnd(elapsed: Double): Double {
        val speed = velocityAt(elapsed)
        if (speed == 0.0) return elapsed
        val legEnd = if (next != null && elapsed >= hold) hold + next.hold else hold
        val edge = elapsed + ((if (speed > 0) 1 else 0) - ratioAfter(elapsed)) / speed
        return max(elapsed, minOf(elapsed + GLIDE_AHEAD, legEnd, edge))
    }

    /**
     * 소식을 받았을 때 마커를 어떻게 옮길지. old는 마지막으로 시킨 이동이고, 마커가 어디 있는지 모르면 null이다.
     * 이동을 다시 걸면 마커가 한 화면 멈춰서 따라가는 카메라까지 튄다. 그래서 걸어 둔 이동이 맞으면 그대로 둔다
     */
    fun plan(old: Glide?, elapsed: Double, now: Double): GlidePlan {
        val current = ratioAfter(elapsed)
        val end = glideEnd(elapsed)
        val endTime = now + end - elapsed
        // 빠르기가 바뀌기 바로 전의 소식이면 마커가 이미 다음 빠르기로 가고 있을 수 있어서, 둘 중 빠른 쪽으로 벗어난 정도를 잰다.
        val speed = max(metersPerSecond(elapsed), metersPerSecond(elapsed + SNAP_SECONDS))
        val actual = old?.let { ratioOf(it.positionAt(now)) }
        if (actual == null || meters(actual, current) > max(SNAP_METERS, speed * SNAP_SECONDS)) {
            return GlidePlan.Jump(still(current, now), resumes = end > elapsed || next != null)
        }
        val tolerance = max(SNAP_METERS, speed * DRIFT_SECONDS)
        val isSameThread = old.from == from && old.to == to
        val isOnTrack = isSameThread && meters(old.target, ratioAfter(elapsed + old.end - now)) <= tolerance
        if (isOnTrack && (old.end - now > GLIDE_RENEW || endTime <= old.end + DRIFT_SECONDS)) return GlidePlan.Keep
        if (end > elapsed) return GlidePlan.Go(Glide(from, to, actual, now, ratioAfter(end), endTime))
        // 멈출 때다. 앞의 이동이 이 자리를 지나 더 가려던 참이면 여기에 세운다.
        val overshoots = old.end > now && (!isSameThread || meters(old.target, current) > tolerance)
        return if (overshoots) GlidePlan.Jump(still(current, now), resumes = false) else GlidePlan.Rest(still(current, now))
    }

    fun still(ratio: Double, now: Double) = Glide(from, to, ratio, now, ratio, now)

    /** point에서 실에 내린 수선의 발이 몇 몫인지 */
    private fun ratioOf(point: Geo): Double {
        val dx = to.mercatorX - from.mercatorX
        val dy = to.mercatorY - from.mercatorY
        val length = dx * dx + dy * dy
        if (length <= 0) return ratio
        return ((point.lng - from.lng) * PI / 180 * dx + (point.mercatorY - from.mercatorY) * dy) / length
    }

    private fun meters(a: Double, b: Double) = positionAt(a).metersTo(positionAt(b))

    private fun metersPerSecond(elapsed: Double) = ratioAfter(elapsed).let { meters(it, it + velocityAt(elapsed)) }

    companion object {
        /** 빠르기가 바뀌는 때까지, 길면 이만큼(초) 앞까지 한 번에 걸어 두고 남은 시간이 GLIDE_RENEW초보다 짧아진 뒤에 온 소식에서 늘려 건다 */
        const val GLIDE_AHEAD = 3600.0
        private const val GLIDE_RENEW = 30.0

        // 있어야 할 자리에서 이 시간(초)만큼 갈 거리보다 더 벗어나 있으면 그 자리로 바로 옮긴다.
        private const val SNAP_SECONDS = 0.5

        // 걸어 둔 이동의 끝이 이 시간(초)만큼 갈 거리보다 더 어긋나면 지금 자리에서 다시 건다.
        const val DRIFT_SECONDS = 0.1

        // 위 두 거리의 최소(m). 멈춰 있을 때도 이 정도 어긋난 것은 그냥 둔다.
        private const val SNAP_METERS = 1.0
    }
}
