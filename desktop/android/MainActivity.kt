package io.github.thethinkmachine.cwemu

import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(object {
            @JavascriptInterface fun feedback() {
                webView.post { webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
            }

            @JavascriptInterface fun preferences(light: Boolean, awake: Boolean) {
                webView.post {
                    webView.keepScreenOn = awake
                    val bars = WindowCompat.getInsetsController(window, webView)
                    bars.isAppearanceLightStatusBars = light
                    bars.isAppearanceLightNavigationBars = light
                }
            }

            @JavascriptInterface fun ready() {
                webView.post { ViewCompat.requestApplyInsets(webView) }
            }
        }, "CWAndroid")

        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val edges = insets.getInsets(WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout())
            val scale = view.resources.displayMetrics.density
            val values = listOf(edges.left,edges.top,edges.right,edges.bottom)
                .joinToString(",") { (it / scale).toString() }
            webView.evaluateJavascript("window.cwInsets?.($values)", null)
            insets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("window.cwBack?.()") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })
    }
}
