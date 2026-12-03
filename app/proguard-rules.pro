# Keep JavascriptInterface bridge methods intact
-keepclassmembers class com.moa.ledger.ui.MainActivity$LedgerJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
