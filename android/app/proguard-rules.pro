# Capacitor & Plugin ProGuard/R8 Rules
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class io.capawesome.capacitorjs.plugins.firebase.authentication.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class com.google.firebase.** { *; }
-dontwarn com.google.errorprone.annotations.**
-dontwarn com.facebook.**
