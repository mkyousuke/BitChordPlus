import Cocoa
import WebKit

private final class BitChordWebView: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        let allowedSelectors: Set<Selector> = [
            #selector(NSText.cut(_:)),
            #selector(NSText.copy(_:)),
            #selector(NSText.paste(_:)),
            #selector(NSText.selectAll(_:)),
            Selector(("undo:")),
            Selector(("redo:")),
        ]
        for item in menu.items {
            guard let action = item.action, allowedSelectors.contains(action) else {
                menu.removeItem(item)
                continue
            }
        }
        super.willOpenMenu(menu, with: event)
        if menu.items.isEmpty {
            menu.cancelTrackingWithoutAnimation()
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var serverProcess: Process?
    private var serverURL: String?
    private var didLoadServerURL = false
    private var appArgs: [String: String] = [:]
    private let outputLock = NSLock()
    private var stdoutBuffer = ""

    private func parseArgs() {
        let args = CommandLine.arguments
        var i = 1
        while i < args.count {
            let arg = args[i]
            if arg.hasPrefix("--"), let eqIdx = arg.firstIndex(of: "=") {
                let key = String(arg[arg.index(arg.startIndex, offsetBy: 2)..<eqIdx])
                let val = String(arg[arg.index(after: eqIdx)...])
                appArgs[key] = val
                i += 1
            } else if arg.hasPrefix("--"), i + 1 < args.count {
                let key = String(arg.dropFirst(2))
                appArgs[key] = args[i + 1]
                i += 2
            } else {
                i += 1
            }
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        parseArgs()
        NSApp.setActivationPolicy(.regular)
        setupMenuBar()
        setupWindowAndWebView()
        loadSplashHTML()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        if let directUrl = appArgs["url"], !directUrl.isEmpty {
            didLoadServerURL = true
            serverURL = directUrl
            loadURL(directUrl)
        } else {
            startBundledServer()
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            window?.makeKeyAndOrderFront(nil)
        }
        NSApp.activate(ignoringOtherApps: true)
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func windowWillClose(_ notification: Notification) {
        stopWebViewPlayback()
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopServerCleanly()
    }

    private func setupMenuBar() {
        let mainMenu = NSMenu()
        let appName = appArgs["title"] ?? "YouTube Music — BitChord"

        // App menu
        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu(title: appName)
        appMenuItem.submenu = appMenu

        appMenu.addItem(withTitle: "À propos de \(appName)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Masquer \(appName)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthersItem = appMenu.addItem(withTitle: "Masquer les autres", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthersItem.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Tout afficher", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quitter \(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        // Edit menu (enables Cmd+C/V/X/A/Z in WKWebView inputs)
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Édition")
        editMenuItem.submenu = editMenu
        editMenu.addItem(withTitle: "Annuler", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = editMenu.addItem(withTitle: "Rétablir", action: Selector(("redo:")), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Couper", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copier", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Coller", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Tout sélectionner", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        // View menu
        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "Affichage")
        viewMenuItem.submenu = viewMenu
        let reloadItem = viewMenu.addItem(withTitle: "Actualiser", action: #selector(reloadWebView), keyEquivalent: "r")
        reloadItem.target = self
        viewMenu.addItem(NSMenuItem.separator())
        let fullScreenItem = viewMenu.addItem(withTitle: "Plein écran", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreenItem.keyEquivalentModifierMask = [.command, .control]

        // Window menu
        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Fenêtre")
        windowMenuItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "Réduire", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(NSMenuItem.separator())
        windowMenu.addItem(withTitle: "Fermer", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu
    }

    @objc private func reloadWebView() {
        webView?.reload()
    }

    private func setupWindowAndWebView() {
        let initialRect = NSRect(x: 0, y: 0, width: 1320, height: 840)
        window = NSWindow(
            contentRect: initialRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = appArgs["title"] ?? "YouTube Music — BitChord"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isMovableByWindowBackground = true
        window.backgroundColor = NSColor(srgbRed: 0.047, green: 0.039, blue: 0.055, alpha: 1.0)
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 880, height: 580)
        window.center()
        window.setFrameAutosaveName("YTMusicBitChordMainWindow")
        window.delegate = self

        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore.default()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsAirPlayForMediaPlayback = true

        if ProcessInfo.processInfo.environment["YTM_DEVTOOLS"] == "1" {
            config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        }

        let nativeClassScript = WKUserScript(
            source: "document.documentElement.classList.add('macos-native-host');",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(nativeClassScript)

        webView = BitChordWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.setValue(false, forKey: "drawsBackground")
        webView.allowsBackForwardNavigationGestures = false
        webView.customUserAgent =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15"

        window.contentView?.addSubview(webView)
    }

    private func loadSplashHTML() {
        let html = """
        <!doctype html>
        <html lang="fr">
        <head><meta charset="utf-8"><style>
          html, body {
            margin: 0; height: 100%; width: 100%;
            background: radial-gradient(circle at 30% 25%, #2a0a14 0%, #0c0a0e 65%);
            color: #f2f0f5;
            font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
            display: flex; align-items: center; justify-content: center; flex-direction: column;
            user-select: none; -webkit-user-select: none;
          }
          .logo {
            width: 58px; height: 58px; border-radius: 50%;
            background: #ff0033;
            box-shadow: 0 12px 36px rgba(255, 0, 51, 0.42);
            display: flex; align-items: center; justify-content: center;
            margin-bottom: 18px;
          }
          .title { font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
          .sub { font-size: 13px; opacity: 0.62; margin-top: 6px; }
        </style></head>
        <body>
          <div class="logo">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#ffffff">
              <polygon points="8,5 8,19 20,12"/>
            </svg>
          </div>
          <div class="title">YouTube Music — BitChord</div>
          <div class="sub">Démarrage du moteur audio…</div>
        </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    private func resolveBundledPaths() -> (node: String, server: String, dist: String)? {
        let resPath = Bundle.main.resourcePath ?? ""
        let nodePath = appArgs["node"] ?? (resPath as NSString).appendingPathComponent("bin/node")
        let serverPath = appArgs["server"] ?? (resPath as NSString).appendingPathComponent("app/server.cjs")
        let distPath = appArgs["dist"] ?? (resPath as NSString).appendingPathComponent("app/dist")
        let fm = FileManager.default
        if fm.isExecutableFile(atPath: nodePath), fm.fileExists(atPath: serverPath) {
            return (nodePath, serverPath, distPath)
        }
        return nil
    }

    private func shutdownStaleBundledServerIfNeeded() {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
        guard let instURL = appSupport?.appendingPathComponent("YT-Music-BitChord/instance.json"),
              let data = try? Data(contentsOf: instURL),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let oldPort = json["port"] as? Int,
              oldPort > 0,
              let shutdownURL = URL(string: "http://127.0.0.1:\(oldPort)/api/internal/shutdown") else {
            return
        }
        var req = URLRequest(url: shutdownURL)
        req.httpMethod = "POST"
        req.timeoutInterval = 0.45
        let sem = DispatchSemaphore(value: 0)
        URLSession.shared.dataTask(with: req) { _, _, _ in
            sem.signal()
        }.resume()
        _ = sem.wait(timeout: .now() + 0.5)
        try? FileManager.default.removeItem(at: instURL)
        Thread.sleep(forTimeInterval: 0.2)
    }

    private func startBundledServer() {
        guard let paths = resolveBundledPaths() else {
            showFatalAlert("Fichiers internes de l’application introuvables (bin/node ou app/server.cjs).")
            return
        }

        shutdownStaleBundledServerIfNeeded()

        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: paths.node)
        proc.arguments = [paths.server]

        var env = ProcessInfo.processInfo.environment
        env["YTM_DESKTOP"] = "1"
        env["YTM_NATIVE_HOST"] = "1"
        env["SERVE_STATIC"] = "1"
        env["YTM_STATIC_DIR"] = paths.dist
        env["PORT"] = env["PORT"] ?? "5173"
        proc.environment = env

        let outPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = outPipe

        outPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard !data.isEmpty, let chunk = String(data: data, encoding: .utf8) else { return }
            self?.consumeServerOutput(chunk)
        }

        proc.terminationHandler = { [weak self] process in
            outPipe.fileHandleForReading.readabilityHandler = nil
            DispatchQueue.main.async {
                guard let self = self else { return }
                if !self.didLoadServerURL && process.terminationStatus != 0 {
                    self.showFatalAlert("Le serveur audio BitChord s’est arrêté de façon inattendue (code \(process.terminationStatus)).")
                }
            }
        }

        do {
            try proc.run()
            self.serverProcess = proc
            scheduleHealthFallback(port: env["PORT"] ?? "5173", expectedPid: Int(proc.processIdentifier))
        } catch {
            showFatalAlert("Impossible de démarrer Node.js : \(error.localizedDescription)")
        }
    }

    private func consumeServerOutput(_ chunk: String) {
        outputLock.lock()
        stdoutBuffer += chunk
        let lines = stdoutBuffer.components(separatedBy: .newlines)
        stdoutBuffer = lines.last ?? ""
        outputLock.unlock()

        for line in lines.dropLast() {
            if line.hasPrefix("YTM_SERVER_READY=") {
                let url = String(line.dropFirst("YTM_SERVER_READY=".count)).trimmingCharacters(in: .whitespacesAndNewlines)
                if !url.isEmpty {
                    DispatchQueue.main.async { [weak self] in
                        self?.onServerReady(url)
                    }
                }
            }
        }
    }

    private func scheduleHealthFallback(port: String, expectedPid: Int) {
        guard let probeURL = URL(string: "http://127.0.0.1:\(port)/api/health") else { return }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            for _ in 0..<24 {
                Thread.sleep(forTimeInterval: 0.35)
                guard let self = self else { return }
                var alreadyLoaded = false
                var stillRunning = false
                DispatchQueue.main.sync {
                    alreadyLoaded = self.didLoadServerURL
                    stillRunning = self.serverProcess?.isRunning == true
                }
                if alreadyLoaded || !stillRunning { return }

                let sem = DispatchSemaphore(value: 0)
                var healthy = false
                let req = URLRequest(url: probeURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 0.5)
                URLSession.shared.dataTask(with: req) { data, resp, _ in
                    if let http = resp as? HTTPURLResponse, http.statusCode == 200,
                       let data = data,
                       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                       (json["ok"] as? Bool) == true {
                        let srvPid = json["pid"] as? Int
                        if srvPid == nil || srvPid == expectedPid {
                            healthy = true
                        }
                    }
                    sem.signal()
                }.resume()
                _ = sem.wait(timeout: .now() + 0.6)

                if healthy {
                    DispatchQueue.main.async {
                        self.onServerReady("http://127.0.0.1:\(port)")
                    }
                    return
                }
            }
        }
    }

    private func onServerReady(_ urlString: String) {
        guard !didLoadServerURL else { return }
        didLoadServerURL = true
        serverURL = urlString
        loadURL(urlString)
    }

    private func loadURL(_ urlString: String) {
        guard let url = URL(string: urlString) else { return }
        webView.load(URLRequest(url: url))
    }

    private func stopWebViewPlayback() {
        let clear = {
            self.webView?.stopLoading()
            self.webView?.loadHTMLString("", baseURL: nil)
        }
        if Thread.isMainThread {
            clear()
        } else {
            DispatchQueue.main.sync {
                clear()
            }
        }
    }

    private func stopServerCleanly() {
        stopWebViewPlayback()
        if let base = serverURL, let shutdownUrl = URL(string: "\(base)/api/internal/shutdown") {
            var req = URLRequest(url: shutdownUrl)
            req.httpMethod = "POST"
            req.timeoutInterval = 0.5
            let sem = DispatchSemaphore(value: 0)
            URLSession.shared.dataTask(with: req) { _, _, _ in
                sem.signal()
            }.resume()
            _ = sem.wait(timeout: .now() + 0.55)
        }

        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
            let deadline = Date().addingTimeInterval(0.8)
            while proc.isRunning && Date() < deadline {
                Thread.sleep(forTimeInterval: 0.05)
            }
            if proc.isRunning {
                kill(proc.processIdentifier, SIGKILL)
            }
        }
        serverProcess = nil
    }

    private func showFatalAlert(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "YouTube Music — BitChord"
        alert.informativeText = message
        alert.alertStyle = .critical
        alert.addButton(withTitle: "Quitter")
        alert.runModal()
        NSApp.terminate(nil)
    }

    // MARK: - WKNavigationDelegate

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        let scheme = (url.scheme ?? "").lowercased()
        let host = (url.host ?? "").lowercased()

        if scheme == "about" || scheme == "blob" || scheme == "data" {
            decisionHandler(.allow)
            return
        }
        if let targetFrame = navigationAction.targetFrame, !targetFrame.isMainFrame {
            decisionHandler(.allow)
            return
        }
        if (scheme == "http" || scheme == "https") && (host == "127.0.0.1" || host == "localhost") {
            decisionHandler(.allow)
            return
        }
        if scheme == "http" || scheme == "https" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.cancel)
    }

    // MARK: - WKUIDelegate

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            let host = (url.host ?? "").lowercased()
            if host == "127.0.0.1" || host == "localhost" {
                webView.load(navigationAction.request)
            } else {
                NSWorkspace.shared.open(url)
            }
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
