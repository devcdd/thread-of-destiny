package kr.co.cdd.threadofdestiny

import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.tan

data class Geo(val lat: Double, val lng: Double) {
    /** 메르카토르 평면의 자리(라디안). y는 북쪽이 크다 */
    val mercatorX get() = lng * PI / 180
    val mercatorY get() = ln(tan(PI / 4 + lat * PI / 360))

    /** 두 곳 사이 거리(m). 가까운 두 곳을 평면으로 보고 잰다 */
    fun metersTo(other: Geo): Double {
        val x = (other.lng - lng) * cos((lat + other.lat) / 2 * PI / 180)
        return hypot(x, other.lat - lat) * 111_320
    }

    /** 메르카토르 평면에서 to까지 곧게 그은 선 위의 자리. 지도가 그리는 실과 같은 선이라 마커가 실을 벗어나지 않는다 */
    fun along(to: Geo, ratio: Double) = Geo(latOf(mercatorY + (to.mercatorY - mercatorY) * ratio), lng + (to.lng - lng) * ratio)

    companion object {
        fun ofMercator(x: Double, y: Double) = Geo(latOf(y), x * 180 / PI)

        private fun latOf(mercatorY: Double) = (2 * atan(exp(mercatorY)) - PI / 2) * 180 / PI
    }
}

class MapFit(val center: Geo, val level: Int)

/** 지도 칸의 크기와, 그 안에서 점들을 넣을 자리를 비우는 여백. 단위는 dp다 */
class MapArea(val width: Double, val height: Double, val top: Double, val bottom: Double, val side: Double)

/**
 * points가 다 보이는 가장 큰 확대 단계와, 여백을 뺀 자리의 가운데에 points가 오는 카메라 위치. 북쪽이 위인 지도로 잰다.
 * scaleAtZero는 확대 단계 0에서 메르카토르 1라디안의 길이(dp)이고 단계마다 두 배가 된다.
 * closest보다 확대하지 않고, 여백을 빼고 남는 자리가 없으면 null이다
 */
fun fitPoints(points: List<Geo>, area: MapArea, scaleAtZero: Double, closest: Int, farthest: Int): MapFit? {
    val first = points.firstOrNull() ?: return null
    if (points.all { it == first }) return MapFit(first, closest)
    val width = area.width - area.side * 2
    val height = area.height - area.top - area.bottom
    if (width <= 0 || height <= 0) return null
    val left = points.minOf { it.mercatorX }
    val right = points.maxOf { it.mercatorX }
    val south = points.minOf { it.mercatorY }
    val north = points.maxOf { it.mercatorY }
    val level = (closest downTo farthest).firstOrNull {
        val scale = scaleAtZero * 2.0.pow(it)
        (right - left) * scale <= width && (north - south) * scale <= height
    } ?: farthest
    val shift = (area.top - area.bottom) / 2 / (scaleAtZero * 2.0.pow(level))
    return MapFit(Geo.ofMercator((left + right) / 2, (south + north) / 2 + shift), level)
}
