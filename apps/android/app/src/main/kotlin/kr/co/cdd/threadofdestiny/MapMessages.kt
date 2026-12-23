package kr.co.cdd.threadofdestiny

import android.graphics.RectF
import androidx.core.graphics.toColorInt
import com.kakao.vectormap.label.TransformMethod
import org.json.JSONArray
import org.json.JSONObject

/** 웹(apps/web/src/features/map/components/NativeMapLayer.tsx)이 map 메시지로 보내는 값들. 필요한 값이 빠진 항목은 버린다 */
class SpriteRef(val key: String, val html: String) {
    companion object {
        fun of(raw: JSONObject?): SpriteRef? {
            val key = raw?.text("key") ?: return null
            return SpriteRef(key, raw.text("html") ?: return null)
        }
    }
}

/** 움직이지 않는 마커 하나. rank는 같은 층에서 겹칠 때 큰 것이 위에 오고, rotation은 북쪽에서 시계 방향 도다 */
class MapPin(val id: String, val at: Geo, val sprite: SpriteRef, val rank: Long, val isClickable: Boolean, val transform: TransformMethod, val rotation: Double) {
    companion object {
        fun of(raw: JSONObject): MapPin? {
            val transform = when (raw.text("transform")) {
                "absoluteRotation" -> TransformMethod.AbsoluteRotation
                "keepUpright" -> TransformMethod.AbsoluteRotation_KeepUpright
                "decal" -> TransformMethod.Decal
                "absoluteRotationDecal" -> TransformMethod.AbsoluteRotation_Decal
                else -> TransformMethod.Default
            }
            return MapPin(
                raw.text("id") ?: return null, geoOf(raw) ?: return null, SpriteRef.of(raw.optJSONObject("sprite")) ?: return null,
                raw.optLong("rank"), raw.optBoolean("clickable", true), transform, raw.number("rotation") ?: 0.0,
            )
        }
    }
}

/** 실시간 위치 점. cone은 북쪽을 가리키게 뜬 방향 부채꼴이고 웹이 보낸 점만 있다 */
class MapDot(val at: Geo, val sprite: SpriteRef, val cone: SpriteRef?, val heading: Double?) {
    companion object {
        fun of(raw: JSONObject): MapDot? {
            val at = geoOf(raw) ?: return null
            val sprite = SpriteRef.of(raw.optJSONObject("sprite")) ?: return null
            return MapDot(at, sprite, SpriteRef.of(raw.optJSONObject("cone")), raw.number("heading"))
        }
    }
}

/** 두 사람의 핀과 둘을 이은 실. fromColor는 내 쪽, toColor는 상대 쪽 색이다 */
class MapScene(raw: JSONObject) {
    data class Thread(val from: Geo, val to: Geo, val fromColor: Int, val toColor: Int)

    val pins = raw.optJSONArray("pins").objects().mapNotNull(MapPin::of)
    val thread = raw.optJSONObject("thread")?.let { ends ->
        val from = geoOf(ends.optJSONObject("from")) ?: return@let null
        val to = geoOf(ends.optJSONObject("to")) ?: return@let null
        Thread(from, to, color(raw.text("threadFrom") ?: raw.text("threadColor")), color(raw.text("threadTo") ?: raw.text("threadColor")))
    }
    val fitTop = raw.number("fitTop")
    val fitBottom = raw.number("fitBottom")

    private fun color(hex: String?) = hex?.takeIf(HEX::matches)?.toColorInt() ?: THREAD_COLOR

    private companion object {
        val HEX = Regex("#[0-9a-fA-F]{6}")
        val THREAD_COLOR = 0xFFC4463C.toInt()
    }
}

class MapTrips(raw: JSONObject, nowMs: Long) {
    /** 만나서 멈춘 동안은 label이 없다 */
    class Item(val id: String, val motion: TripMotion, val icon: SpriteRef, val label: SpriteRef?)

    class Meeting(val at: Geo, val label: SpriteRef, val hearts: SpriteRef)

    val items = raw.optJSONArray("items").objects().mapNotNull(::item)
    val meeting = raw.optJSONObject("meeting")?.let(::meeting)

    /** 빠르기가 곧 바뀌거나 곧 만날 때 쓸 그림. 미리 떠 둔다 */
    val prefetch = raw.optJSONArray("prefetch").objects().mapNotNull(SpriteRef::of)

    /** 웹이 이 자리들을 계산한 때(ms). 이상한 값이 와도 엉뚱한 곳으로 가지 않게 몇 초 안일 때만 믿는다 */
    val computedAt = raw.number("sentAt")?.toLong()?.takeIf { it - nowMs in -5_000..100 } ?: nowMs

    private fun item(raw: JSONObject): Item? {
        val next = raw.optJSONObject("next")?.let { leg -> TripMotion.Leg(leg.number("velocity") ?: return@let null, (leg.number("hold") ?: return@let null) / 1000) }
        val motion = TripMotion(
            geoOf(raw.optJSONObject("from")) ?: return null, geoOf(raw.optJSONObject("to")) ?: return null, raw.number("ratio") ?: return null,
            raw.number("velocity") ?: 0.0, (raw.number("hold") ?: 0.0) / 1000, next,
        )
        return Item(raw.text("id") ?: return null, motion, SpriteRef.of(raw.optJSONObject("icon")) ?: return null, SpriteRef.of(raw.optJSONObject("label")))
    }

    private fun meeting(raw: JSONObject): Meeting? {
        val at = spotOf(raw.optJSONObject("at")) ?: return null
        val label = SpriteRef.of(raw.optJSONObject("label")) ?: return null
        return Meeting(at, label, SpriteRef.of(raw.optJSONObject("hearts")) ?: return null)
    }
}

fun geoOf(raw: JSONObject?): Geo? {
    val lat = raw?.number("lat") ?: return null
    return Geo(lat, raw.number("lng") ?: return null)
}

/** 지도 위의 한 곳. 좌표이거나, 두 사람을 이은 실을 따라 ratio(0~1)만큼 간 곳이다 */
fun spotOf(raw: JSONObject?): Geo? {
    val from = geoOf(raw?.optJSONObject("from")) ?: return geoOf(raw)
    return from.along(geoOf(raw?.optJSONObject("to")) ?: return null, raw?.number("ratio") ?: return null)
}

fun rectOf(raw: JSONObject?): RectF? {
    val x = raw?.number("x")?.toFloat() ?: return null
    val y = raw.number("y")?.toFloat() ?: return null
    return RectF(x, y, x + (raw.number("width")?.toFloat() ?: return null), y + (raw.number("height")?.toFloat() ?: return null))
}

fun JSONObject.number(name: String): Double? = (opt(name) as? Number)?.toDouble()

fun JSONObject.text(name: String): String? = opt(name) as? String

fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull(::optJSONObject)