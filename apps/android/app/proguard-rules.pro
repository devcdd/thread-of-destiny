# 카카오 SDK 문서(Android 시작하기)의 규칙이다.
-keep class com.kakao.sdk.**.model.* { <fields>; }
-dontwarn org.bouncycastle.jsse.**
-dontwarn org.conscrypt.*
-dontwarn org.openjsse.**
-if interface * { @retrofit2.http.* <methods>; }
-keep,allowobfuscation interface <1>
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation
-if interface * { @retrofit2.http.* public *** *(...); }
-keep,allowoptimization,allowshrinking,allowobfuscation class <3>
-keep,allowobfuscation,allowshrinking class retrofit2.Response

# 카카오맵 SDK는 네이티브 코드가 자바 클래스와 필드를 이름으로 찾는데 AAR에 규칙이 없다.
-keep class com.kakao.vectormap.** { *; }
