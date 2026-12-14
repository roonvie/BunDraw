import SwiftUI
import AppKit
import UniformTypeIdentifiers

enum Tool {
    case brush
    case eraser
    case picker
}

enum Screen {
    case home
    case editor
}

enum HomeTab {
    case create
    case settings
}

/// The four appearance choices in Settings.
enum AppearanceMode: String, CaseIterable, Identifiable {
    case bread
    case light
    case dark
    case system

    var id: String { rawValue }

    var title: String {
        switch self {
        case .bread: return "Default"
        case .light: return "Light"
        case .dark: return "Dark"
        case .system: return "System"
        }
    }

    var subtitle: String {
        switch self {
        case .bread: return "The warm bread theme"
        case .light: return "Bright cream and brown"
        case .dark: return "Easy on the eyes at night"
        case .system: return "Matches your Mac"
        }
    }

    /// What to tell macOS so window chrome, menus and sliders match.
    var preferredScheme: ColorScheme? {
        switch self {
        case .bread: return .dark
        case .light: return .light
        case .dark: return .dark
        case .system: return nil
        }
    }

    /// The concrete look, given the Mac's current appearance (used by System).
    func resolved(systemIsDark: Bool) -> ThemeKind {
        switch self {
        case .bread: return .bread
        case .light: return .light
        case .dark: return .dark
        case .system: return systemIsDark ? .dark : .light
        }
    }
}

struct CanvasPreset: Identifiable {
    let id: Int
    let name: String
    let w: Int
    let h: Int
    let note: String
}

enum Presets {
    static let all: [CanvasPreset] = [
        CanvasPreset(id: 0, name: "HD Landscape", w: 1280, h: 720, note: "YouTube, 16:9"),
        CanvasPreset(id: 1, name: "Full HD", w: 1920, h: 1080, note: "Crisp 16:9"),
        CanvasPreset(id: 2, name: "Square", w: 1080, h: 1080, note: "Instagram post"),
        CanvasPreset(id: 3, name: "Reels & Stories", w: 1080, h: 1920, note: "Vertical 9:16"),
        CanvasPreset(id: 4, name: "Portrait", w: 1080, h: 1350, note: "Instagram 4:5"),
        CanvasPreset(id: 5, name: "Quick Sketch", w: 854, h: 480, note: "SD 16:9")
    ]
}

struct Snapshot {
    var frames: [Frame]
    var frameIndex: Int
    var layerID: UUID
}

final class AppState: ObservableObject {
    static let layerNames = ["Dough", "Crust", "Sesame", "Glaze", "Butter", "Jam"]
    static let breadNames = ["Sourdough", "Brioche", "Ciabatta", "Baguette", "Focaccia",
                             "Pretzel", "Bagel", "Croissant", "Pumpernickel", "Milk Bun"]
    static let bakingLines = ["Kneading the frames…", "Letting the dough rise…", "Preheating to 350°…",
                              "Baking your animation…", "Brushing on some butter…", "Cooling on the rack…"]
    static let maxLayers = 100
    static let recentsKey = "BunDrawRecents"
    static let appearanceKey = "BunDrawAppearance"

    @Published var screen: Screen = .home
    @Published var homeTab: HomeTab = .create
    @Published var appearance: AppearanceMode = .bread {
        didSet {
            UserDefaults.standard.set(appearance.rawValue, forKey: AppState.appearanceKey)
        }
    }
    @Published var data: ProjectData
    @Published var currentFrame = 0 {
        didSet {
            if currentFrame != oldValue { syncLayerSelection() }
        }
    }
    @Published var currentLayerID: UUID

    @Published var tool: Tool = .brush
    @Published var brushKind: BrushKind = .roundBrush
    @Published var eraserKind: BrushKind = .hardEraser
    @Published var brushSize: Double = 8
    @Published var eraserSize: Double = 30
    @Published var opacity: Double = 1
    @Published var color: RGBA = .hex(0x3B1F0E)
    @Published var bgColor: RGBA = .hex(0xFFFFFF)
    /// 0 = every stroke has the same width, 1 = width follows pen / trackpad pressure completely.
    @Published var pressureSensitivity: Double = 0.7

    @Published var onionEnabled = true
    @Published var onionCount = 1
    @Published var isPlaying = false
    @Published var loop = true

    @Published var status = "Fresh dough, ready to draw. 🍞"
    @Published var fileURL: URL?
    @Published var isDirty = false
    @Published var canUndo = false
    @Published var canRedo = false
    @Published var hasClipboard = false

    @Published var exportProgress: Double?
    @Published var exportLabel = ""
    @Published var showBunRain = false
    @Published var showNewProject = false

    @Published var newFPS = 12
    @Published var recents: [URL] = []
    @Published var hasAutosave = false

    private var undoStack: [Snapshot] = []
    private var redoStack: [Snapshot] = []
    private var clipboard: Frame?
    private var timer: Timer?
    private var autosaveItem: DispatchWorkItem?
    private var lastLayerIndex = 0
    private var toolBeforePicker: Tool = .brush

    // MARK: - Init

    init() {
        var d = AppState.makeProject(width: 1280, height: 720, fps: 12)
        AppState.sanitize(&d)
        _data = Published(initialValue: d)
        _currentLayerID = Published(initialValue: d.frames[0].layers[0].id)
        loadRecents()
        hasAutosave = AppState.loadAutosave() != nil
        if let raw = UserDefaults.standard.string(forKey: AppState.appearanceKey),
           let mode = AppearanceMode(rawValue: raw) {
            appearance = mode
        }
    }

    static func makeProject(name: String? = nil, width: Int, height: Int, fps: Int) -> ProjectData {
        ProjectData(name: name ?? (breadNames.randomElement() ?? "Sourdough"),
                    width: width,
                    height: height,
                    fps: fps,
                    background: .hex(0xFFFFFF),
                    frames: [Frame()])
    }

    static func sanitize(_ d: inout ProjectData) {
        d.width = min(4096, max(16, d.width))
        d.height = min(4096, max(16, d.height))
        d.fps = min(60, max(1, d.fps))
        if d.frames.isEmpty { d.frames = [Frame()] }
        for i in d.frames.indices where d.frames[i].layers.isEmpty {
            d.frames[i].layers = [LayerInfo(name: layerNames[0])]
        }
    }

    var windowTitle: String {
        "Bun Draw — \(data.name)\(isDirty ? " •" : "")"
    }

    // MARK: - Brush helpers

    var activeKind: BrushKind { tool == .eraser ? eraserKind : brushKind }
    var activeSize: Double { tool == .eraser ? eraserSize : brushSize }

    func selectBrush(_ k: BrushKind) {
        if k.spec.isEraser {
            eraserKind = k
            tool = .eraser
        } else {
            brushKind = k
            tool = .brush
        }
        status = "\(k.spec.icon) \(k.spec.name)"
    }

    func toggleEraser() {
        tool = (tool == .eraser) ? .brush : .eraser
    }

    func togglePicker() {
        if tool == .picker {
            tool = toolBeforePicker
        } else {
            toolBeforePicker = tool
            tool = .picker
            status = "Color picker: click the canvas to pick a color."
        }
    }

    func adjustSize(up: Bool) {
        if tool == .eraser {
            let step = max(2, eraserSize * 0.12)
            eraserSize = up ? min(200, eraserSize + step) : max(4, eraserSize - step)
        } else {
            let step = max(1, brushSize * 0.12)
            brushSize = up ? min(100, brushSize + step) : max(1, brushSize - step)
        }
    }

    func adjustOpacity(up: Bool) {
        opacity = up ? min(1, opacity + 0.1) : max(0.05, opacity - 0.1)
    }

    func swapColors() {
        let c = color
        color = bgColor
        bgColor = c
    }

    func resetColors() {
        color = .hex(0x000000)
        bgColor = .hex(0xFFFFFF)
    }

    func pickColor(x: CGFloat, y: CGFloat) {
        guard currentFrame < data.frames.count else { return }
        let ix = Int(x.rounded(.down))
        let iy = Int(y.rounded(.down))
        guard ix >= 0, iy >= 0, ix < data.width, iy < data.height else { return }
        if let c = Renderer.sampleColor(frame: data.frames[currentFrame], data: data, x: ix, y: iy) {
            color = c
            status = "Picked a color. 🎨"
        }
        if tool == .picker { tool = toolBeforePicker }
    }

    // MARK: - Undo / redo

    private func snapshot() -> Snapshot {
        Snapshot(frames: data.frames, frameIndex: currentFrame, layerID: currentLayerID)
    }

    private func syncUndoFlags() {
        canUndo = !undoStack.isEmpty
        canRedo = !redoStack.isEmpty
    }

    func pushUndo() {
        undoStack.append(snapshot())
        if undoStack.count > 150 { undoStack.removeFirst() }
        redoStack.removeAll()
        syncUndoFlags()
    }

    private func restore(_ s: Snapshot) {
        data.frames = s.frames
        currentFrame = max(0, min(s.frameIndex, data.frames.count - 1))
        currentLayerID = s.layerID
        syncLayerSelection()
        markDirty()
    }

    func undo() {
        guard let s = undoStack.popLast() else { return }
        stopPlayback()
        redoStack.append(snapshot())
        restore(s)
        syncUndoFlags()
    }

    func redo() {
        guard let s = redoStack.popLast() else { return }
        stopPlayback()
        undoStack.append(snapshot())
        restore(s)
        syncUndoFlags()
    }

    // MARK: - Drawing

    func commit(_ stroke: Stroke) {
        guard currentFrame < data.frames.count else { return }
        pushUndo()
        data.frames[currentFrame].strokes[currentLayerID, default: []].append(stroke)
        data.frames[currentFrame].rev = RevCounter.bump()
        markDirty()
    }

    // MARK: - Frames

    func gotoFrame(_ i: Int) {
        if isPlaying { stopPlayback() }
        currentFrame = max(0, min(data.frames.count - 1, i))
    }

    func addFrame() {
        pushUndo()
        data.frames.insert(Frame(), at: currentFrame + 1)
        currentFrame += 1
        markDirty()
    }

    func duplicateFrame() {
        pushUndo()
        var f = data.frames[currentFrame]
        f.id = UUID()
        f.rev = RevCounter.bump()
        data.frames.insert(f, at: currentFrame + 1)
        currentFrame += 1
        markDirty()
    }

    func deleteFrame() {
        pushUndo()
        if data.frames.count == 1 {
            data.frames[0] = Frame()
            syncLayerSelection()
            markDirty()
            return
        }
        data.frames.remove(at: currentFrame)
        currentFrame = min(currentFrame, data.frames.count - 1)
        syncLayerSelection()
        markDirty()
    }

    func clearFrame() {
        pushUndo()
        data.frames[currentFrame].strokes = [:]
        data.frames[currentFrame].rev = RevCounter.bump()
        markDirty()
    }

    func copyFrame() {
        clipboard = data.frames[currentFrame]
        hasClipboard = true
        status = "Frame \(currentFrame + 1) copied."
    }

    func pasteFrame() {
        guard var f = clipboard else { return }
        pushUndo()
        f.id = UUID()
        f.rev = RevCounter.bump()
        data.frames.insert(f, at: currentFrame + 1)
        currentFrame += 1
        markDirty()
    }

    // MARK: - Layers (every frame has its own)

    var frameLayers: [LayerInfo] {
        data.frames.indices.contains(currentFrame) ? data.frames[currentFrame].layers : []
    }

    var layerIndex: Int {
        frameLayers.firstIndex(where: { $0.id == currentLayerID }) ?? 0
    }

    func selectLayer(_ id: UUID) {
        currentLayerID = id
        if let i = frameLayers.firstIndex(where: { $0.id == id }) { lastLayerIndex = i }
    }

    /// Keeps the selected layer valid when you switch frames.
    func syncLayerSelection() {
        guard currentFrame < data.frames.count else { return }
        let layers = data.frames[currentFrame].layers
        guard !layers.isEmpty else { return }
        if layers.contains(where: { $0.id == currentLayerID }) { return }
        let i = min(max(0, lastLayerIndex), layers.count - 1)
        currentLayerID = layers[i].id
    }

    func addLayer() {
        guard currentFrame < data.frames.count else { return }
        let count = data.frames[currentFrame].layers.count
        guard count < AppState.maxLayers else {
            status = "\(AppState.maxLayers) layers is plenty of dough!"
            return
        }
        pushUndo()
        let name = count < AppState.layerNames.count ? AppState.layerNames[count] : "Layer \(count + 1)"
        let layer = LayerInfo(name: name)
        let at = min(count, layerIndex + 1)
        data.frames[currentFrame].layers.insert(layer, at: at)
        data.frames[currentFrame].rev = RevCounter.bump()
        selectLayer(layer.id)
        status = "New layer on frame \(currentFrame + 1) only."
        markDirty()
    }

    func duplicateLayer() {
        guard currentFrame < data.frames.count else { return }
        let count = data.frames[currentFrame].layers.count
        guard count < AppState.maxLayers else {
            status = "\(AppState.maxLayers) layers is plenty of dough!"
            return
        }
        let idx = layerIndex
        let source = data.frames[currentFrame].layers[idx]
        pushUndo()
        var copy = source
        copy.id = UUID()
        copy.name = source.name + " copy"
        data.frames[currentFrame].layers.insert(copy, at: idx + 1)
        data.frames[currentFrame].strokes[copy.id] = data.frames[currentFrame].strokes[source.id] ?? []
        data.frames[currentFrame].rev = RevCounter.bump()
        selectLayer(copy.id)
        markDirty()
    }

    func deleteLayer() {
        guard currentFrame < data.frames.count else { return }
        guard data.frames[currentFrame].layers.count > 1 else {
            status = "You need at least one layer."
            return
        }
        pushUndo()
        let id = currentLayerID
        let idx = layerIndex
        data.frames[currentFrame].layers.remove(at: idx)
        data.frames[currentFrame].strokes[id] = nil
        data.frames[currentFrame].rev = RevCounter.bump()
        let layers = data.frames[currentFrame].layers
        selectLayer(layers[max(0, min(idx - 1, layers.count - 1))].id)
        markDirty()
    }

    func clearLayer() {
        guard currentFrame < data.frames.count else { return }
        guard !(data.frames[currentFrame].strokes[currentLayerID] ?? []).isEmpty else { return }
        pushUndo()
        data.frames[currentFrame].strokes[currentLayerID] = nil
        data.frames[currentFrame].rev = RevCounter.bump()
        markDirty()
    }

    func moveLayer(up: Bool) {
        guard currentFrame < data.frames.count else { return }
        let idx = layerIndex
        let target = up ? idx + 1 : idx - 1
        guard target >= 0, target < data.frames[currentFrame].layers.count else { return }
        pushUndo()
        data.frames[currentFrame].layers.swapAt(idx, target)
        data.frames[currentFrame].rev = RevCounter.bump()
        lastLayerIndex = target
        markDirty()
    }

    func selectNeighborLayer(up: Bool) {
        let layers = frameLayers
        let target = layerIndex + (up ? 1 : -1)
        guard target >= 0, target < layers.count else { return }
        selectLayer(layers[target].id)
    }

    func layerBinding<T>(_ id: UUID, _ keyPath: WritableKeyPath<LayerInfo, T>, fallback: T) -> Binding<T> {
        Binding(
            get: {
                guard self.currentFrame < self.data.frames.count else { return fallback }
                return self.data.frames[self.currentFrame].layers.first(where: { $0.id == id })?[keyPath: keyPath] ?? fallback
            },
            set: { newValue in
                guard self.currentFrame < self.data.frames.count,
                      let i = self.data.frames[self.currentFrame].layers.firstIndex(where: { $0.id == id })
                else { return }
                self.data.frames[self.currentFrame].layers[i][keyPath: keyPath] = newValue
                self.markDirty()
            }
        )
    }

    // MARK: - Playback

    func setFPS(_ v: Int) {
        data.fps = min(60, max(1, v))
        markDirty()
        if isPlaying {
            stopPlayback()
            startPlayback()
        }
    }

    func togglePlay() {
        if isPlaying { stopPlayback() } else { startPlayback() }
    }

    func startPlayback() {
        guard data.frames.count > 1 else {
            status = "Add a few frames first. Buns don't animate themselves! 🍞"
            return
        }
        if currentFrame >= data.frames.count - 1 && !loop { currentFrame = 0 }
        isPlaying = true
        prewarm()
        let interval = 1.0 / Double(max(1, data.fps))
        let t = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { [weak self] _ in
            self?.tick()
        }
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }

    func stopPlayback() {
        timer?.invalidate()
        timer = nil
        if isPlaying { isPlaying = false }
    }

    private func tick() {
        if currentFrame + 1 < data.frames.count {
            currentFrame += 1
        } else if loop {
            currentFrame = 0
        } else {
            stopPlayback()
        }
    }

    /// Renders every frame on a background queue so playback doesn't stutter.
    private func prewarm() {
        let d = data
        DispatchQueue.global(qos: .userInitiated).async {
            for f in d.frames {
                _ = Renderer.cachedImage(frame: f, layers: f.layers, width: d.width, height: d.height,
                                         scale: 1, background: nil, tint: nil)
            }
        }
    }

    // MARK: - Projects / files

    static var fileType: UTType {
        UTType(filenameExtension: "bundraw") ?? .json
    }

    static var autosaveURL: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("BunDraw", isDirectory: true)
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base.appendingPathComponent("autosave-v2.bundraw")
    }

    static func loadAutosave() -> ProjectData? {
        guard let raw = try? Data(contentsOf: autosaveURL) else { return nil }
        return try? JSONDecoder().decode(ProjectData.self, from: raw)
    }

    func markDirty() {
        if !isDirty { isDirty = true }
        autosaveItem?.cancel()
        let snap = data
        let item = DispatchWorkItem {
            if let raw = try? JSONEncoder().encode(snap) {
                try? raw.write(to: AppState.autosaveURL, options: .atomic)
            }
        }
        autosaveItem = item
        DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + 2, execute: item)
    }

    private func replaceProject(_ d: ProjectData, url: URL?) {
        stopPlayback()
        var project = d
        AppState.sanitize(&project)
        data = project
        currentFrame = 0
        currentLayerID = project.frames[0].layers[0].id
        lastLayerIndex = 0
        undoStack.removeAll()
        redoStack.removeAll()
        syncUndoFlags()
        fileURL = url
        isDirty = false
    }

    func newProject(width: Int, height: Int, fps: Int) {
        let d = AppState.makeProject(width: width, height: height, fps: fps)
        replaceProject(d, url: nil)
        screen = .editor
        status = "Fresh dough: \(d.name). Start drawing! 🍞"
    }

    func startNew(_ preset: CanvasPreset) {
        newProject(width: preset.w, height: preset.h, fps: newFPS)
    }

    func continueLast() {
        guard let d = AppState.loadAutosave() else {
            hasAutosave = false
            return
        }
        replaceProject(d, url: nil)
        screen = .editor
        status = "Welcome back, baker! 🍞"
    }

    func goHome() {
        stopPlayback()
        autosaveItem?.cancel()
        if let raw = try? JSONEncoder().encode(data) {
            try? raw.write(to: AppState.autosaveURL, options: .atomic)
        }
        hasAutosave = true
        screen = .home
    }

    // Recent files

    func loadRecents() {
        let paths = UserDefaults.standard.stringArray(forKey: AppState.recentsKey) ?? []
        recents = paths.map { URL(fileURLWithPath: $0) }
            .filter { FileManager.default.fileExists(atPath: $0.path) }
    }

    private func addRecent(_ url: URL) {
        var list = recents.filter { $0 != url }
        list.insert(url, at: 0)
        recents = Array(list.prefix(8))
        UserDefaults.standard.set(recents.map { $0.path }, forKey: AppState.recentsKey)
    }

    func save() {
        if let url = fileURL {
            write(to: url)
        } else {
            saveAs()
        }
    }

    func saveAs() {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [AppState.fileType]
        panel.nameFieldStringValue = "\(data.name).bundraw"
        panel.canCreateDirectories = true
        guard panel.runModal() == .OK, let url = panel.url else { return }
        write(to: url)
    }

    private func write(to url: URL) {
        do {
            let raw = try JSONEncoder().encode(data)
            try raw.write(to: url, options: .atomic)
            fileURL = url
            isDirty = false
            addRecent(url)
            status = "Saved. Fresh out of the oven! 🍞"
        } catch {
            status = "Couldn't save: \(error.localizedDescription)"
        }
    }

    func openProject() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [AppState.fileType]
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let url = panel.url else { return }
        open(url: url)
    }

    func open(url: URL) {
        do {
            let raw = try Data(contentsOf: url)
            let d = try JSONDecoder().decode(ProjectData.self, from: raw)
            replaceProject(d, url: url)
            addRecent(url)
            screen = .editor
            status = "Opened \(d.name)."
        } catch {
            status = "Couldn't open that file: \(error.localizedDescription)"
        }
    }

    // MARK: - Export

    func export(_ kind: ExportKind) {
        guard exportProgress == nil else { return }
        stopPlayback()

        let url: URL
        switch kind {
        case .mp4:
            let p = NSSavePanel()
            p.allowedContentTypes = [.mpeg4Movie]
            p.nameFieldStringValue = "\(data.name).mp4"
            guard p.runModal() == .OK, let u = p.url else { return }
            url = u
        case .gif:
            let p = NSSavePanel()
            p.allowedContentTypes = [.gif]
            p.nameFieldStringValue = "\(data.name).gif"
            guard p.runModal() == .OK, let u = p.url else { return }
            url = u
        case .png:
            let p = NSOpenPanel()
            p.canChooseFiles = false
            p.canChooseDirectories = true
            p.canCreateDirectories = true
            p.prompt = "Choose Folder"
            p.message = "Pick where to put the PNG sequence"
            guard p.runModal() == .OK, let u = p.url else { return }
            url = u
        }

        let snap = data
        exportProgress = 0
        exportLabel = AppState.bakingLines[0]

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            do {
                let out = try Exporter.run(kind, data: snap, to: url) { p in
                    DispatchQueue.main.async {
                        self?.exportProgress = p
                        let lines = AppState.bakingLines
                        self?.exportLabel = lines[min(lines.count - 1, Int(p * Double(lines.count)))]
                    }
                }
                DispatchQueue.main.async {
                    self?.exportProgress = nil
                    self?.status = "Your animation is baked! \(out.lastPathComponent) 🥖"
                    NSWorkspace.shared.activateFileViewerSelecting([out])
                }
            } catch {
                DispatchQueue.main.async {
                    self?.exportProgress = nil
                    self?.status = "Export failed: \(error.localizedDescription)"
                }
            }
        }
    }

    // MARK: - Easter eggs

    func bakeBuns(secret: Bool) {
        showBunRain = true
        status = secret ? "You found the secret bun! 🥯 It's buns all the way down."
                        : "Fresh buns, straight from the oven! 🥐"
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            self?.showBunRain = false
        }
    }
}
