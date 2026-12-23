plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.moa.ledger"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.moa.ledger"
        minSdk = 26
        targetSdk = 34
        versionCode = 12
        versionName = "1.0.11"
    }

    signingConfigs {
        create("fixedDebug") {
            val ksPath = System.getenv("MOA_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("MOA_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("MOA_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("MOA_KEY_PASSWORD") ?: ""
                storeType = "PKCS12"
            }
        }
    }

    buildTypes {
        debug {
            val ksPath = System.getenv("MOA_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                signingConfig = signingConfigs.getByName("fixedDebug")
            }
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
