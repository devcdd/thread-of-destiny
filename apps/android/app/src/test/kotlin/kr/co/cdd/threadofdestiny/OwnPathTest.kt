package kr.co.cdd.threadofdestiny

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OwnPathTest {
    @Test
    fun `우리 웹의 path만 받는다`() {
        for (path in listOf("/", "/decide/1?tab=2", "/invite?code=ABC")) assertTrue(path, isOwnPath(path))
        for (path in listOf("", "decide", "//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)")) assertFalse(path, isOwnPath(path))
    }
}
