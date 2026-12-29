package kr.co.cdd.threadofdestiny

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.database.Cursor
import android.os.Handler
import android.os.Looper
import android.provider.CalendarContract.Attendees
import android.provider.CalendarContract.Calendars
import android.provider.CalendarContract.Events
import android.provider.CalendarContract.Instances
import android.provider.CalendarContract
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeParseException

/**
 * 휴대폰 캘린더의 일정을 읽어 웹에 넘긴다. 읽기만 하고 고치지 않으며, 앱도 웹도 서버로 보내지 않는다.
 * 메시지 형식은 iOS의 DeviceCalendar.swift와 같다
 */
class DeviceCalendar(private val context: Context, private val emit: (JSONObject) -> Unit) {
    private val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
        override fun onChange(selfChange: Boolean) = emit(JSONObject().put("event", "changed"))
    }
    private var isObserving = false

    suspend fun handle(message: JSONObject, askPermission: suspend (String) -> Boolean): Any? = when (message.optString("action")) {
        "status" -> status()
        "request" -> {
            if (status() == "undetermined") {
                store().edit { putBoolean(ASKED_KEY, true) }
                askPermission(Manifest.permission.READ_CALENDAR)
            }
            status()
        }
        "list" -> {
            requireAccess()
            withContext(Dispatchers.IO) { calendars() }
        }
        "events" -> {
            requireAccess()
            val from = day(message.optString("from"))
            val to = day(message.optString("to"))
            val ids = message.optJSONArray("calendarIds").let { raw -> (0 until (raw?.length() ?: 0)).mapTo(HashSet()) { raw!!.optString(it) } }
            withContext(Dispatchers.IO) { events(from, to, ids) }
        }
        else -> throw BridgeError("모르는 캘린더 동작입니다")
    }

    fun stop() {
        if (isObserving) context.contentResolver.unregisterContentObserver(observer)
        isObserving = false
    }

    private fun status() = when {
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED -> "granted"
        store().getBoolean(ASKED_KEY, false) -> "denied"
        else -> "undetermined"
    }

    private fun requireAccess() {
        if (status() != "granted") throw BridgeError("캘린더 접근을 허용하지 않았습니다")
        // 권한이 없을 때 등록하면 SecurityException이 나서 처음 읽을 때 등록한다.
        if (isObserving) return
        context.contentResolver.registerContentObserver(CalendarContract.CONTENT_URI, true, observer)
        isObserving = true
    }

    private fun calendars(): JSONArray {
        val columns = arrayOf(Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.ACCOUNT_NAME, Calendars.CALENDAR_COLOR)
        val cursor = context.contentResolver.query(Calendars.CONTENT_URI, columns, null, null, Calendars._ID)
        return cursor.toJson {
            JSONObject()
                .put("id", it.getString(0))
                .put("title", it.getString(1).orEmpty())
                .put("account", it.getString(2).orEmpty())
                .put("color", hex(it.getInt(3)))
        }
    }

    /** 반복 일정은 회차마다 하나씩 나온다. 시간대 때문에 가장자리 날이 빠지지 않게 앞뒤로 하루씩 넓혀 찾고, 웹이 날짜로 다시 거른다 */
    private fun events(from: LocalDate, to: LocalDate, calendarIds: Set<String>): JSONArray {
        if (calendarIds.isEmpty()) return JSONArray()
        val uri = Instances.CONTENT_URI.buildUpon().let {
            ContentUris.appendId(it, from.minusDays(1).atStartOfDay(KOREA).toInstant().toEpochMilli())
            ContentUris.appendId(it, to.plusDays(2).atStartOfDay(KOREA).toInstant().toEpochMilli())
            it.build()
        }
        val columns = arrayOf(
            Instances.EVENT_ID, Instances.BEGIN, Instances.END, Events.ALL_DAY, Events.TITLE, Events.EVENT_LOCATION, Events.CALENDAR_ID, Events.UID_2445,
        )
        // 값이 비어 있는 일정도 있어서 is not으로 견준다.
        val selection = "${Events.CALENDAR_ID} in (${calendarIds.joinToString(",") { "?" }})" +
            " and ${Events.STATUS} is not ${Events.STATUS_CANCELED}" +
            " and ${Events.SELF_ATTENDEE_STATUS} is not ${Attendees.ATTENDEE_STATUS_DECLINED}"
        val cursor = context.contentResolver.query(uri, columns, selection, calendarIds.toTypedArray(), Instances.BEGIN)
        return cursor.toJson {
            val begin = it.getLong(1)
            val end = it.getLong(2)
            val isAllDay = it.getInt(3) == 1
            val event = JSONObject()
                .put("id", "${it.getLong(0)}:$begin")
                .put("title", it.getString(4).orEmpty())
                .put("location", it.getString(5).orEmpty())
                .put("calendarId", it.getString(6))
                .put("uid", it.getString(7).orEmpty())
                .put("isAllDay", isAllDay)
            if (isAllDay) {
                val (startsOn, endsOn) = allDayRange(begin, end)
                event.put("startsOn", startsOn).put("endsOn", endsOn)
            } else {
                event.put("startAt", begin).put("endAt", end)
            }
        }
    }

    private fun Cursor?.toJson(read: (Cursor) -> JSONObject): JSONArray {
        val list = JSONArray()
        this?.use { while (it.moveToNext()) list.put(read(it)) }
        return list
    }

    private fun day(value: String): LocalDate = try {
        LocalDate.parse(value)
    } catch (_: DateTimeParseException) {
        throw BridgeError("from, to가 필요합니다")
    }

    private fun store() = context.getSharedPreferences("calendar", Context.MODE_PRIVATE)

    companion object {
        private const val ASKED_KEY = "asked"
        private val KOREA = ZoneId.of("Asia/Seoul")

        /** 종일 일정은 UTC 자정으로 오고 끝이 마지막 날의 다음 날 0시다. 마지막 날을 포함한 날짜로 바꾼다 */
        fun allDayRange(begin: Long, end: Long): Pair<String, String> {
            val first = Instant.ofEpochMilli(begin).atZone(ZoneOffset.UTC).toLocalDate()
            val last = Instant.ofEpochMilli(end - 1).atZone(ZoneOffset.UTC).toLocalDate()
            return first.toString() to maxOf(first, last).toString()
        }

        fun hex(color: Int) = "#%06x".format(color and 0xffffff)
    }
}
