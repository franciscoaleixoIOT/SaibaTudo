import java.util.Properties

plugins {
    id("com.android.application")
}

// Reutiliza exatamente a mesma chave de upload do net.saibatudo.quimica (../keystore.properties ou variáveis do CI).
val keystoreProps = Properties().apply {
    val f = rootProject.file("../keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun signingProp(key: String, env: String): String? =
    (keystoreProps.getProperty(key) ?: System.getenv(env))?.takeIf { it.isNotBlank() }

android {
    namespace = "net.saibatudo.quimica"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "net.saibatudo.quimica"
        minSdk = 24
        targetSdk = 37
        versionCode = 6
        versionName = "1.0.5"
    }

    val releaseSigning = signingProp("storeFile", "SAIBATUDO_STORE_FILE")?.let { storePath ->
        signingConfigs.create("release") {
            storeFile = rootProject.file("../$storePath")
            storePassword = signingProp("storePassword", "SAIBATUDO_STORE_PASSWORD")
            keyAlias = signingProp("keyAlias", "SAIBATUDO_KEY_ALIAS")
            keyPassword = signingProp("keyPassword", "SAIBATUDO_KEY_PASSWORD")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = releaseSigning
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.6.2")
}
