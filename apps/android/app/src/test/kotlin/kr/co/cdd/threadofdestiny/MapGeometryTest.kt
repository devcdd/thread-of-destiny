package kr.co.cdd.threadofdestiny

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.pow

class MapGeometryTest {
    private val seoul = Geo(37.5665, 126.9780)
    private val suwon = Geo(37.2820, 127.0170)
    private val scale = 256 / (2 * PI)
    private val area = MapArea(width = 411.0, height = 798.0, top = 180.0, bottom = 120.0, side = 40.0)

    /** 카메라가 fit일 때 point가 놓이는 자리(dp). 지도 칸의 왼쪽 위가 0이다 */
    private fun screenOf(point: Geo, fit: MapFit, scaleAtZero: Double): Pair<Double, Double> {
        val pixels = scaleAtZero * 2.0.pow(fit.level)
        return area.width / 2 + (point.mercatorX - fit.center.mercatorX) * pixels to area.height / 2 - (point.mercatorY - fit.center.mercatorY) * pixels
    }

    @Test
    fun `실 위의 자리는 메르카토르 평면에서 곧게 간다`() {
        val middle = seoul.along(suwon, 0.5)
        assertEquals((seoul.mercatorY + suwon.mercatorY) / 2, middle.mercatorY, 1e-12)
        assertEquals((seoul.lng + suwon.lng) / 2, middle.lng, 1e-9)
        assertEquals(suwon.lat, seoul.along(suwon, 1.0).lat, 1e-9)
    }

    @Test
    fun `두 사람이 여백 안에 들어오는 가장 큰 단계로 맞춘다`() {
        for (scaleAtZero in listOf(scale, scale * 4 / 3, scale * 0.8)) {
            val fit = fitPoints(listOf(seoul, suwon), area, scaleAtZero, closest = 17, farthest = 0)!!
            val (_, top) = screenOf(seoul, fit, scaleAtZero)
            val (_, bottom) = screenOf(suwon, fit, scaleAtZero)
            assertTrue(top >= area.top - 0.01 && bottom <= area.height - area.bottom + 0.01)
            assertEquals("여백을 뺀 자리의 가운데", (area.top + area.height - area.bottom) / 2, (top + bottom) / 2, 0.01)
            assertTrue("한 단계 더 확대하면 넘친다", (bottom - top) * 2 > area.height - area.top - area.bottom)
        }
    }

    @Test
    fun `가까워도 closest보다 확대하지 않는다`() {
        val near = Geo(seoul.lat + 0.00001, seoul.lng)
        assertEquals(17, fitPoints(listOf(seoul, near), area, scale, closest = 17, farthest = 0)!!.level)
        assertEquals(17, fitPoints(listOf(seoul), area, scale, closest = 17, farthest = 0)!!.level)
    }

    @Test
    fun `점이 없거나 여백을 빼고 남는 자리가 없으면 맞추지 않는다`() {
        assertNull(fitPoints(emptyList(), area, scale, closest = 17, farthest = 0))
        assertNull(fitPoints(listOf(seoul, suwon), MapArea(411.0, 200.0, 180.0, 120.0, 40.0), scale, closest = 17, farthest = 0))
    }

    @Test
    fun `거리는 미터로 잰다`() {
        assertTrue(abs(seoul.metersTo(suwon) - 31_800) < 200)
    }
}
