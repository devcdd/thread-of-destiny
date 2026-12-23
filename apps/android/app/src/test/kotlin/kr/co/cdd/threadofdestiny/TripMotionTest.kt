package kr.co.cdd.threadofdestiny

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class TripMotionTest {
    private val from = Geo(37.5665, 126.9780)
    private val to = Geo(37.2820, 127.0170)

    // 100초에 끝까지 가는 빠르기
    private val speed = 0.01

    private fun motion(ratio: Double, velocity: Double = speed, hold: Double = 1_000.0, next: TripMotion.Leg? = null) = TripMotion(from, to, ratio, velocity, hold, next)

    private fun going(plan: GlidePlan) = (plan as GlidePlan.Go).glide

    @Test
    fun `처음 온 소식은 제자리에 놓고 다시 출발시킨다`() {
        val plan = motion(0.2).plan(null, elapsed = 10.0, now = 500.0) as GlidePlan.Jump
        assertEquals(0.3, plan.glide.start, 1e-9)
        assertTrue(plan.resumes)
    }

    @Test
    fun `실의 끝까지 한 번에 걸어 두고 같은 소식이 또 오면 그대로 둔다`() {
        val glide = going(motion(0.2).plan(motion(0.2).still(0.2, 500.0), elapsed = 0.0, now = 500.0))
        assertEquals(1.0, glide.target, 1e-9)
        assertEquals(580.0, glide.end, 1e-6)
        assertSame(GlidePlan.Keep, motion(0.3).plan(glide, elapsed = 0.0, now = 510.0))
    }

    @Test
    fun `있어야 할 자리에서 멀리 벗어나 있으면 바로 옮긴다`() {
        val glide = motion(0.2).still(0.2, 500.0)
        val plan = motion(0.5).plan(glide, elapsed = 0.0, now = 500.0) as GlidePlan.Jump
        assertEquals(0.5, plan.glide.target, 1e-9)
    }

    @Test
    fun `빠르기가 바뀌는 때에서 끊고 다음 구간으로 이어 간다`() {
        val meeting = motion(0.2, hold = 30.0, next = TripMotion.Leg(velocity = 0.0, hold = 300.0))
        assertEquals(30.0, meeting.glideEnd(0.0), 1e-9)
        assertEquals(0.5, meeting.ratioAfter(30.0), 1e-9)
        assertEquals("만나서 쉬는 동안은 그 자리다", 0.5, meeting.ratioAfter(200.0), 1e-9)

        val boosting = motion(0.5, velocity = 0.0, hold = 10.0, next = TripMotion.Leg(velocity = 0.05, hold = 4.0))
        assertEquals(0.7, boosting.ratioAfter(14.0), 1e-9)
        assertEquals(14.0, boosting.glideEnd(10.0), 1e-9)
    }

    @Test
    fun `멈춰 있는 소식은 서 있는 마커를 건드리지 않는다`() {
        val still = motion(0.5, velocity = 0.0)
        assertTrue(still.plan(still.still(0.5, 500.0), elapsed = 0.0, now = 500.0) is GlidePlan.Keep)
    }

    @Test
    fun `지나쳐 갈 이동이 걸려 있으면 멈출 자리에 세운다`() {
        val moving = Glide(from, to, 0.4, 490.0, 1.0, 550.0)
        val plan = motion(0.5, velocity = 0.0).plan(moving, elapsed = 0.0, now = 500.0) as GlidePlan.Jump
        assertEquals(0.5, plan.glide.target, 1e-9)
        assertFalse(plan.resumes)
    }

    @Test
    fun `뒤로 가는 이동은 실의 처음에서 끝난다`() {
        val glide = going(motion(0.3, velocity = -speed).plan(motion(0.3).still(0.3, 500.0), elapsed = 0.0, now = 500.0))
        assertEquals(0.0, glide.target, 1e-9)
        assertEquals(530.0, glide.end, 1e-6)
    }
}
