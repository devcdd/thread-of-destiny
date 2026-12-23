import java.util.Properties

plugins {
    id("com.android.application")
}

// Firebase 콘솔에서 받은 파일이 있을 때만 푸시를 켠다. 없어도 앱은 빌드되고 capabilities에서 pushRegister가 빠진다.
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

fun setting(name: String) = providers.gradleProperty("tod.$name").get()

// 업로드 키는 저장소 밖에 둔다. 파일이 없으면 release는 서명하지 않은 채로 빌드된다.
val signingFile = File(System.getProperty("user.home"), ".config/thread-of-destiny/android-upload.properties")
val signing = Properties().apply { if (signingFile.exists()) signingFile.inputStream().use(::load) }

android {
    namespace = "kr.co.cdd.threadofdestiny"
    compileSdk = 36

    defaultConfig {
        applicationId = "kr.co.cdd.threadofdestiny"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "BASE_URL", "\"${setting("baseUrl")}\"")
        buildConfigField("String", "KAKAO_NATIVE_APP_KEY", "\"${setting("kakaoNativeAppKey")}\"")
        buildConfigField("String", "APPLE_SERVICE_ID", "\"${setting("appleServiceId")}\"")
        manifestPlaceholders["kakaoScheme"] = "kakao${setting("kakaoNativeAppKey")}"
    }

    signingConfigs {
        if (signingFile.exists()) {
            create("upload") {
                storeFile = File(signing.getProperty("storeFile"))
                storePassword = signing.getProperty("storePassword")
                keyAlias = signing.getProperty("keyAlias")
                keyPassword = signing.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("upload")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        // 화면은 모두 웹이 그리고 앱 문구는 한국어뿐이다.
        disable += listOf("MissingTranslation", "GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion", "VectorPath")
        // FragmentActivity를 쓰지 않아서 카카오 SDK와 Firebase가 끌어온 옛 fragment와 부딪힐 일이 없다.
        disable += "InvalidFragmentVersionForActivityResult"
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.13.1")
    implementation("androidx.browser:browser:1.10.0")
    implementation("androidx.core:core-ktx:1.18.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("com.google.firebase:firebase-messaging:26.0.3")
    implementation("com.kakao.maps.open:android:2.15.2")
    implementation("com.kakao.sdk:v2-user:2.26.0")

    testImplementation("junit:junit:4.13.2")
}
