package kr.co.cdd.threadofdestiny

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

class DeviceCalendarTest {
    private fun at(iso: String) = Instant.parse(iso).toEpochMilli()

    @Test
    fun `종일 일정은 마지막 날을 포함한 날짜로 바꾼다`() {
        assertEquals("2026-12-10" to "2026-12-10", DeviceCalendar.allDayRange(at("2026-12-10T00:00:00Z"), at("2026-12-11T00:00:00Z")))
        assertEquals("2026-12-10" to "2026-12-12", DeviceCalendar.allDayRange(at("2026-12-10T00:00:00Z"), at("2026-12-13T00:00:00Z")))
    }

    @Test
    fun `길이가 없는 종일 일정은 시작하는 날 하루로 본다`() {
        assertEquals("2026-12-10" to "2026-12-10", DeviceCalendar.allDayRange(at("2026-12-10T00:00:00Z"), at("2026-12-10T00:00:00Z")))
    }

    @Test
    fun `색에서 투명도를 뺀다`() {
        assertEquals("#0a80ff", DeviceCalendar.hex(0xff0a80ff.toInt()))
    }
}
