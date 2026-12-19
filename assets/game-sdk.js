// Local no-op replacement for the ad/analytics SDK the game was built against.
// The compiled game still calls these functions, so they must exist.
(function () {
    function done(v) { return Promise.resolve(v); }
    function noop() {}
    var sdk = {
        init: function () { return done(); },
        initWithVideoHB: function () { return done(); },
        commercialBreak: function (fn) { if (typeof fn === "function") fn(); return done(); },
        rewardedBreak: function (fn) { if (typeof fn === "function") fn(); return done(true); },
        shareableURL: function () { return done(window.location.href); },
        getLeaderboard: function () { return done([]); },
        getURLParam: function (name) { return new URLSearchParams(window.location.search).get(name) || ""; },
        getLanguage: function () { return (navigator.language || "en").toLowerCase().split("-")[0]; },
        // Repurposed: the patched game (mod.py) reads this while loading a level to find a level picked on the page.
        // The reward callback runs a moment after SendMessage, so the number is handed over once, then it is 0 again.
        isAdBlocked: function () {
            try { if (window.__rhLoadHook) window.__rhLoadHook(); } catch (e) {}
            try { if (window.__rhReplay) window.__rhReplay(); } catch (e) {}
            try { if (window.__stRedirect) window.__stRedirect(); } catch (e) {}
            var now = Date.now(), s = window.__pendingSeq, L;
            // one-off sequence for a NEW solo map: answers the game's next reads in order (see DEVELOPER_NOTES.md)
            if (s && now < s.until) { var r = s.vals[s.i++]; if (s.i >= s.vals.length) window.__pendingSeq = null; return r; }
            var n = window.__pendingLevel | 0; window.__pendingLevel = 0;
            if (!n && (L = window.__lockedSeq)) {            // "always" mode on a new solo map: same two answers for every load
                if (now - L.t > 1500) L.i = 0;
                L.t = now; return L.vals[Math.min(L.i++, L.vals.length - 1)];
            }
            if (!n && window.__lockedLevel) n = window.__lockedLevel | 0;
            return n;
        },
        displayAd: function (container, size, onCanDestroy, onDisplayed) { if (onDisplayed) onDisplayed(false); },
        destroyAd: noop
    };
    ["captureError", "customEvent", "gameInteractive", "gameLoadingFinished", "gameLoadingProgress",
     "gameLoadingStart", "happyTime", "logError", "muteAd", "roundEnd",
     "roundStart", "sendHighscore", "setDebug", "setDebugTouchOverlayController", "setLogging",
     "setPlayerAge", "enableEventTracking", "measure"].forEach(function (k) { sdk[k] = noop; });
    sdk.gameplayStop = function () { try { if (window.__rhStopped) window.__rhStopped(); } catch (e) {} };
    sdk.gameplayStart = function () { try { if (window.__rhStarted) window.__rhStarted(); } catch (e) {} };
    window.GameSDK = sdk;
})();
