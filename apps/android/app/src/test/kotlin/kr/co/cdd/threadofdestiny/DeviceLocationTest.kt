package kr.co.cdd.threadofdestiny

import org.junit.Assert.assertEquals
import org.junit.Test

class DeviceLocationTest {
    @Test
    fun `북쪽을 지나는 회전은 작은 쪽으로 잰다`() {
        assertEquals(20.0, DeviceLocation.turnBetween(350.0, 10.0), 0.001)
        assertEquals(20.0, DeviceLocation.turnBetween(10.0, 350.0), 0.001)
        assertEquals(180.0, DeviceLocation.turnBetween(0.0, 180.0), 0.001)
        assertEquals(5.0, DeviceLocation.turnBetween(90.0, 95.0), 0.001)
    }
}
