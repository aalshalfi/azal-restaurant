plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// AZAL kitchen tablet app (PRINT-APP-1). stagingDebug = test app (test key); productionRelease = live app (live key from CI secrets).
android {
    namespace = "com.azal.kitchen"
    compileSdk = 35
    defaultConfig {
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "0.1." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }
    // Two separate apps that can sit side by side on one tablet. "staging" talks to the test system only;
    // "production" talks to the live site (real orders). Only public values: site address and publishable keys
    // (both already public in supabase-config.js). No service key, ever.
    flavorDimensions += "env"
    productFlavors {
        create("staging") {
            dimension = "env"
            applicationId = "com.azal.kitchen.staging"
            resValue("string", "app_name", "AZAL Kitchen (staging)")
            buildConfigField("String", "SITE_URL", "\"https://staging.azalrestaurant.com/staff.html\"")
            buildConfigField("String", "SUPABASE_URL", "\"https://msvmrwxiatxnldqtxspw.supabase.co\"")
            buildConfigField("String", "SUPABASE_ANON", "\"sb_publishable_6_VggE_-6rXdkjZg7Q3lnw_S6QHznUM\"")
            buildConfigField("String", "ENV_LABEL", "\"STAGING\"")
            buildConfigField("String", "UPDATE_PREFIX", "\"kitchen-staging-\"")
            buildConfigField("String", "UPDATE_ASSET", "\"azal-kitchen-staging.apk\"")
        }
        create("production") {
            dimension = "env"
            applicationId = "com.azal.kitchen"
            resValue("string", "app_name", "AZAL Kitchen")
            buildConfigField("String", "SITE_URL", "\"https://aalshalfi.github.io/azal-restaurant/staff.html\"")
            buildConfigField("String", "SUPABASE_URL", "\"https://nrnkhnmlgkjytyryinlj.supabase.co\"")
            buildConfigField("String", "SUPABASE_ANON", "\"sb_publishable_x6N1FfiEb5kSVvDxwE5Ilw_TJWNEwhv\"")
            buildConfigField("String", "ENV_LABEL", "\"LIVE\"")
            buildConfigField("String", "UPDATE_PREFIX", "\"kitchen-live-\"")
            buildConfigField("String", "UPDATE_ASSET", "\"azal-kitchen.apk\"")
        }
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
        // The LIVE key is never in the repository. CI writes it from the repository secrets
        // KITCHEN_KEYSTORE_B64 / KITCHEN_KEYSTORE_PASSWORD (alias "azalkitchen") to android/app/live.keystore.
        create("live") {
            storeFile = file("live.keystore")
            storePassword = System.getenv("KITCHEN_KEYSTORE_PASSWORD") ?: ""
            keyAlias = "azalkitchen"
            keyPassword = System.getenv("KITCHEN_KEYSTORE_PASSWORD") ?: ""
        }
    }
    buildTypes {
        getByName("debug") { signingConfig = signingConfigs.getByName("testkey") }
        getByName("release") { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("live") }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
