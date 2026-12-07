plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// AZAL kitchen tablet app (PRINT-APP-1 step S2). Test builds point at STAGING only.
// Only public values here: the staging site address and the staging publishable (anon) key, both already public
// in supabase-config.js. No service key, ever.
android {
    namespace = "com.azal.kitchen"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.azal.kitchen.staging"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "0.1." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
        buildConfigField("String", "SITE_URL", "\"https://staging.azalrestaurant.com/staff.html\"")
        buildConfigField("String", "SUPABASE_URL", "\"https://msvmrwxiatxnldqtxspw.supabase.co\"")
        buildConfigField("String", "SUPABASE_ANON", "\"sb_publishable_6_VggE_-6rXdkjZg7Q3lnw_S6QHznUM\"")
        buildConfigField("String", "ENV_LABEL", "\"STAGING\"")
    }
    signingConfigs {
        // A fixed TEST key (committed on purpose, password "android"), so each new test build installs over the
        // last one. It is not a release key; a production build will use a key the owner holds.
        create("testkey") {
            storeFile = file("azal-test.keystore")
            storePassword = "android"
            keyAlias = "azaltest"
            keyPassword = "android"
        }
    }
    buildTypes {
        getByName("debug") { signingConfig = signingConfigs.getByName("testkey") }
        getByName("release") { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("testkey") }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
