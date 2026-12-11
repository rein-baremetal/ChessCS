plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val sfEngine: String = (project.findProperty("sfEngine") as String?) ?: "sf17"
val engineFolder = when (sfEngine) { "master" -> "engine_a/master"; "sf17" -> "engine_b/sf17"; else -> "engine_a/$sfEngine" }
val engineSrc = rootProject.file("$engineFolder/src")
if (!engineSrc.resolve("evaluate.h").exists()) {
    throw GradleException("Stockfish sources missing: ${engineSrc}. Run scripts/fetch-engine.sh $sfEngine (or commit the full $engineFolder folder).")
}

android {
    namespace = "com.chesscs.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.chesscs.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "2.0.0"

        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a", "x86_64")
        }
        externalNativeBuild {
            cmake {
                cppFlags += "-std=c++17"
                arguments += listOf("-DSF_SRC=${engineSrc.absolutePath}", "-DANDROID_STL=c++_static")
            }
        }
    }

    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
        }
    }

    // Release signing: set these environment variables (GitHub secrets) to sign with your own key.
    // Without them the release build is signed with the debug key, which is fine for installing and testing.
    val keystorePath: String? = System.getenv("CS_KEYSTORE_PATH")
    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("CS_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("CS_KEY_ALIAS")
                keyPassword = System.getenv("CS_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystorePath != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    // The network is read straight from the APK before being copied, so keep it uncompressed.
    androidResources {
        noCompress += listOf("nnue")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
