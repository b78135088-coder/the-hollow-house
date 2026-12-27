# The game runs entirely inside the WebView; JavaScript is reached through evaluateJavascript only,
# so there are no @JavascriptInterface classes to keep. The default Android optimise rules suffice.
-keepattributes SourceFile,LineNumberTable
-dontwarn org.jetbrains.annotations.**
