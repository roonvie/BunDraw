import SwiftUI
import AppKit

// MARK: - Small view models
// (Plain ObservableObjects instead of @State, so this builds with only the Command Line Tools.)

final class LogoModel: ObservableObject {
    var clicks = 0
    var lastClick = Date.distantPast
    @Published var wiggle = false

    /// Five quick taps on the logo = secret bun rain.
    func tap(_ state: AppState) {
        let now = Date()
        if now.timeIntervalSince(lastClick) > 1.5 { clicks = 0 }
        lastClick = now
        clicks += 1
        withAnimation(.spring(response: 0.2, dampingFraction: 0.3)) { wiggle.toggle() }
        if clicks >= 5 {
            clicks = 0
            state.bakeBuns(secret: true)
        }
    }
}

final class NewProjectModel: ObservableObject {
    @Published var selected = 0
    @Published var fps = 12
}

final class PulseModel: ObservableObject {
    @Published var pulse = false
}

// MARK: - Small reusable pieces

struct PanelTitle: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 11, weight: .heavy, design: .rounded))
            .tracking(1.2)
            .foregroundColor(Theme.tan)
    }
}

struct IconButton: View {
    @Environment(\.isEnabled) var isEnabled
    let icon: String
    var label: String? = nil
    var selected = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: icon)
                if let label = label { Text(label) }
            }
            .font(.system(size: 13, weight: .semibold, design: .rounded))
            .padding(.horizontal, label == nil ? 8 : 10)
            .padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 8).fill(selected ? Theme.gold : Theme.panelLight))
            .foregroundColor(selected ? Theme.onGold : Theme.cream)
            .opacity(isEnabled ? 1 : 0.4)
        }
        .buttonStyle(.plain)
    }
}

struct LabeledSlider: View {
    let title: String
    @Binding var value: Double
    let range: ClosedRange<Double>
    let format: (Double) -> String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title).font(.system(size: 12, weight: .semibold, design: .rounded))
                Spacer()
                Text(format(value)).font(.system(size: 12, design: .rounded)).foregroundColor(Theme.textDim)
            }
            Slider(value: $value, in: range).tint(Theme.gold)
        }
        .foregroundColor(Theme.cream)
    }
}

// MARK: - Root

struct ContentView: View {
    @EnvironmentObject var state: AppState
    @Environment(\.colorScheme) private var systemScheme

    var body: some View {
        // Pick the look first; everything below reads it. When it changes, the whole tree is rebuilt.
        let kind = state.appearance.resolved(systemIsDark: systemScheme == .dark)
        let _ = Theme.apply(kind)
        ZStack {
            Theme.bg.ignoresSafeArea()
            if state.screen == .home {
                HomeView()
            } else {
                EditorView()
            }
            if state.showBunRain { BunRain() }
            if let p = state.exportProgress { ExportOverlay(progress: p) }
        }
        .id(kind)
        .frame(minWidth: 1120, minHeight: 720)
        .sheet(isPresented: $state.showNewProject) {
            NewProjectSheet().environmentObject(state)
        }
        .onAppear { NSApp.activate(ignoringOtherApps: true) }
    }
}

struct EditorView: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        VStack(spacing: 0) {
            TopBar()
            HStack(spacing: 0) {
                LeftPanel().frame(width: 250)
                VStack(spacing: 0) {
                    CanvasView(state: state)
                    TransportBar()
                    FrameStrip()
                }
                RightPanel().frame(width: 240)
            }
            StatusBar()
        }
    }
}

// MARK: - Home screen

struct HomeView: View {
    @EnvironmentObject var state: AppState
    @StateObject private var logo = LogoModel()
    private let columns = [GridItem(.adaptive(minimum: 190), spacing: 16)]

    var body: some View {
        ScrollView {
            VStack(spacing: 30) {
                header
                tabBar
                if state.homeTab == .create {
                    newSection
                    openSection
                } else {
                    settingsSection
                }
            }
            .padding(.vertical, 44)
            .padding(.horizontal, 40)
            .frame(maxWidth: 940)
            .frame(maxWidth: .infinity)
        }
        .onAppear { state.loadRecents() }
    }

    private var header: some View {
        VStack(spacing: 8) {
            BunLogo(size: 170)
                .rotationEffect(.degrees(logo.wiggle ? 8 : 0))
                .onTapGesture { logo.tap(state) }
            Text("Bun Draw")
                .font(.system(size: 44, weight: .heavy, design: .rounded))
                .foregroundColor(Theme.cream)
            Text("Fresh-baked frame-by-frame animation")
                .font(.system(size: 15, weight: .medium, design: .rounded))
                .foregroundColor(Theme.textDim)
        }
    }

    private var tabBar: some View {
        HStack(spacing: 8) {
            TabPill(icon: "paintbrush.pointed.fill", title: "Create", selected: state.homeTab == .create) {
                state.homeTab = .create
            }
            TabPill(icon: "gearshape.fill", title: "Settings", selected: state.homeTab == .settings) {
                state.homeTab = .settings
            }
        }
    }

    private var settingsSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            PanelTitle("Appearance")
            LazyVGrid(columns: columns, spacing: 16) {
                ForEach(AppearanceMode.allCases) { mode in
                    AppearanceCard(mode: mode, selected: state.appearance == mode) {
                        state.appearance = mode
                    }
                }
            }
            Text("System switches between Light and Dark by itself to match your Mac.")
                .font(.system(size: 12, design: .rounded))
                .foregroundColor(Theme.textDim)
        }
    }

    private var newSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                PanelTitle("Start a new drawing")
                Spacer()
                Text("FPS")
                    .font(.system(size: 12, weight: .semibold, design: .rounded))
                    .foregroundColor(Theme.cream)
                Stepper(value: $state.newFPS, in: 1...60) {
                    Text("\(state.newFPS)")
                        .font(.system(size: 13, weight: .bold, design: .rounded))
                        .foregroundColor(Theme.gold)
                        .frame(width: 26, alignment: .trailing)
                }
            }
            LazyVGrid(columns: columns, spacing: 16) {
                ForEach(Presets.all) { p in
                    PresetCard(preset: p) { state.startNew(p) }
                }
            }
        }
    }

    private var openSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            PanelTitle("Pick up where you left off")
            HStack(spacing: 12) {
                if state.hasAutosave {
                    HomeButton(icon: "clock.arrow.circlepath", title: "Continue last drawing") {
                        state.continueLast()
                    }
                }
                HomeButton(icon: "folder", title: "Open a project…") {
                    state.openProject()
                }
                Spacer()
            }
            if !state.recents.isEmpty {
                VStack(spacing: 6) {
                    ForEach(state.recents, id: \.self) { url in
                        RecentRow(url: url) { state.open(url: url) }
                    }
                }
            }
            Text(state.status)
                .font(.system(size: 12, design: .rounded))
                .foregroundColor(Theme.textDim)
        }
    }
}

struct PresetCard: View {
    let preset: CanvasPreset
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 8).fill(Theme.panelLight)
                    Rectangle()
                        .fill(Color.white)
                        .aspectRatio(CGFloat(preset.w) / CGFloat(preset.h), contentMode: .fit)
                        .frame(width: 100, height: 64)
                        .shadow(color: Color.black.opacity(0.3), radius: 3, y: 2)
                }
                .frame(height: 88)
                VStack(spacing: 2) {
                    Text(preset.name)
                        .font(.system(size: 14, weight: .bold, design: .rounded))
                        .foregroundColor(Theme.cream)
                    Text("\(preset.w) × \(preset.h)")
                        .font(.system(size: 12, design: .rounded))
                        .foregroundColor(Theme.gold)
                    Text(preset.note)
                        .font(.system(size: 11, design: .rounded))
                        .foregroundColor(Theme.textDim)
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 14).fill(Theme.panel))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.panelLight, lineWidth: 1.5))
        }
        .buttonStyle(.plain)
    }
}

struct HomeButton: View {
    let icon: String
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                Image(systemName: icon)
                Text(title)
            }
            .font(.system(size: 14, weight: .bold, design: .rounded))
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(RoundedRectangle(cornerRadius: 10).fill(Theme.crust))
            .foregroundColor(Theme.cream)
        }
        .buttonStyle(.plain)
    }
}

struct RecentRow: View {
    let url: URL
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: "film")
                Text(url.deletingPathExtension().lastPathComponent)
                    .font(.system(size: 13, weight: .semibold, design: .rounded))
                Spacer()
                Text(url.deletingLastPathComponent().lastPathComponent)
                    .font(.system(size: 11, design: .rounded))
                    .foregroundColor(Theme.textDim)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(RoundedRectangle(cornerRadius: 9).fill(Theme.panel))
            .foregroundColor(Theme.cream)
        }
        .buttonStyle(.plain)
    }
}

struct TabPill: View {
    let icon: String
    let title: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 7) {
                Image(systemName: icon)
                Text(title)
            }
            .font(.system(size: 14, weight: .bold, design: .rounded))
            .padding(.horizontal, 18)
            .padding(.vertical, 9)
            .background(Capsule().fill(selected ? Theme.gold : Theme.panel))
            .foregroundColor(selected ? Theme.onGold : Theme.cream)
        }
        .buttonStyle(.plain)
    }
}

/// A tiny mock-up of the app in one look.
struct ThemePreview: View {
    let colors: ThemeColors

    var body: some View {
        ZStack {
            Rectangle().fill(colors.bg)
            HStack(spacing: 5) {
                RoundedRectangle(cornerRadius: 3).fill(colors.panel).frame(width: 22)
                VStack(spacing: 5) {
                    RoundedRectangle(cornerRadius: 3).fill(Color.white)
                    HStack(spacing: 4) {
                        Capsule().fill(colors.gold).frame(height: 8)
                        Capsule().fill(colors.panelLight).frame(height: 8)
                        Capsule().fill(colors.crust).frame(height: 8)
                    }
                }
                RoundedRectangle(cornerRadius: 3).fill(colors.panel).frame(width: 22)
            }
            .padding(9)
        }
    }
}

struct AppearanceCard: View {
    let mode: AppearanceMode
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 10) {
                preview
                    .frame(height: 84)
                    .clipShape(RoundedRectangle(cornerRadius: 9))
                    .overlay(RoundedRectangle(cornerRadius: 9).stroke(Color.black.opacity(0.18), lineWidth: 1))
                VStack(spacing: 2) {
                    HStack(spacing: 6) {
                        Text(mode.title)
                            .font(.system(size: 14, weight: .bold, design: .rounded))
                        if selected {
                            Image(systemName: "checkmark.circle.fill").foregroundColor(Theme.gold)
                        }
                    }
                    .foregroundColor(Theme.cream)
                    Text(mode.subtitle)
                        .font(.system(size: 11, design: .rounded))
                        .foregroundColor(Theme.textDim)
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 14).fill(Theme.panel))
            .overlay(RoundedRectangle(cornerRadius: 14)
                .stroke(selected ? Theme.gold : Theme.panelLight, lineWidth: selected ? 3 : 1.5))
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private var preview: some View {
        switch mode {
        case .bread:
            ThemePreview(colors: .bread)
        case .light:
            ThemePreview(colors: .light)
        case .dark:
            ThemePreview(colors: .dark)
        case .system:
            // Half light, half dark
            ZStack {
                ThemePreview(colors: .light)
                ThemePreview(colors: .dark)
                    .mask(HStack(spacing: 0) {
                        Color.clear
                        Color.black
                    })
            }
        }
    }
}

// MARK: - Top bar

struct TopBar: View {
    @EnvironmentObject var state: AppState
    @StateObject private var logo = LogoModel()

    var body: some View {
        HStack(spacing: 10) {
            BunLogo(size: 40)
                .rotationEffect(.degrees(logo.wiggle ? 14 : 0))
                .onTapGesture { logo.tap(state) }
            VStack(alignment: .leading, spacing: 0) {
                Text("Bun Draw")
                    .font(.system(size: 18, weight: .heavy, design: .rounded))
                    .foregroundColor(Theme.cream)
                TextField("Project name", text: $state.data.name)
                    .textFieldStyle(.plain)
                    .font(.system(size: 12, design: .rounded))
                    .foregroundColor(Theme.textDim)
                    .frame(width: 150)
            }

            Spacer().frame(width: 10)

            IconButton(icon: "house.fill", label: "Home") { state.goHome() }
            IconButton(icon: "doc.badge.plus", label: "New") { state.showNewProject = true }
            IconButton(icon: "folder", label: "Open") { state.openProject() }
            IconButton(icon: "square.and.arrow.down", label: "Save") { state.save() }
            Menu {
                Button("MP4 video…") { state.export(.mp4) }
                Button("Animated GIF…") { state.export(.gif) }
                Button("PNG sequence…") { state.export(.png) }
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: "square.and.arrow.up")
                    Text("Export")
                }
                .font(.system(size: 13, weight: .semibold, design: .rounded))
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .background(RoundedRectangle(cornerRadius: 8).fill(Theme.crust))
                .foregroundColor(Theme.cream)
            }
            .menuStyle(.borderlessButton)
            .menuIndicator(.hidden)
            .fixedSize()

            Spacer()

            IconButton(icon: "arrow.uturn.backward") { state.undo() }
                .disabled(!state.canUndo)
                .help("Undo")
            IconButton(icon: "arrow.uturn.forward") { state.redo() }
                .disabled(!state.canRedo)
                .help("Redo")
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(Theme.panel)
    }
}

// MARK: - Left panel (tools, brushes, pressure, colors)

struct LeftPanel: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                ToolRow()
                BrushGrid()
                SizeSection()
                PressureSection()
                ColorSection()
            }
            .padding(14)
        }
        .background(Theme.panel)
    }
}

struct ToolRow: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            PanelTitle("Tools")
            HStack(spacing: 6) {
                IconButton(icon: "paintbrush.pointed.fill", label: "Brush", selected: state.tool == .brush) {
                    state.tool = .brush
                }
                .help("Brush (B)")
                IconButton(icon: "eraser.fill", label: "Eraser", selected: state.tool == .eraser) {
                    state.tool = .eraser
                }
                .help("Eraser (E)")
                IconButton(icon: "eyedropper", label: "Pick", selected: state.tool == .picker) {
                    state.togglePicker()
                }
                .help("Color picker (P, or ⌘-click)")
            }
        }
    }
}

struct BrushButton: View {
    let kind: BrushKind
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Text(kind.spec.icon).font(.system(size: 14))
                Text(kind.spec.name)
                    .font(.system(size: 11, weight: .semibold, design: .rounded))
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 8).fill(selected ? Theme.gold : Theme.panelLight))
            .foregroundColor(selected ? Theme.onGold : Theme.cream)
        }
        .buttonStyle(.plain)
    }
}

struct BrushGrid: View {
    @EnvironmentObject var state: AppState
    private let columns = [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)]

    var body: some View {
        let kinds = state.tool == .eraser ? BrushKind.erasers : BrushKind.paintBrushes
        let selected = state.activeKind
        VStack(alignment: .leading, spacing: 8) {
            PanelTitle(state.tool == .eraser ? "Erasers" : "Brushes · \(kinds.count)")
            LazyVGrid(columns: columns, spacing: 6) {
                ForEach(kinds) { k in
                    BrushButton(kind: k, selected: k == selected) { state.selectBrush(k) }
                }
            }
        }
    }
}

struct SizeSection: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if state.tool == .eraser {
                LabeledSlider(title: "Eraser size", value: $state.eraserSize, range: 4...200) {
                    "\(Int($0)) px"
                }
            } else {
                LabeledSlider(title: "Brush size", value: $state.brushSize, range: 1...100) {
                    "\(Int($0)) px"
                }
                LabeledSlider(title: "Opacity", value: $state.opacity, range: 0.05...1) {
                    "\(Int($0 * 100))%"
                }
            }
        }
    }
}

struct PressureSection: View {
    @EnvironmentObject var state: AppState

    private var pressureWord: String {
        switch state.pressureSensitivity {
        case ..<0.05: return "Flatbread (off)"
        case ..<0.4: return "Soft roll"
        case ..<0.75: return "Fluffy bun"
        default: return "Brioche (max)"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            PanelTitle("Pressure sensitivity")
            Slider(value: $state.pressureSensitivity, in: 0...1).tint(Theme.gold)
            HStack {
                Text(pressureWord).font(.system(size: 12, weight: .bold, design: .rounded))
                Spacer()
                Text("\(Int(state.pressureSensitivity * 100))%")
                    .font(.system(size: 12, design: .rounded))
                    .foregroundColor(Theme.textDim)
            }
            .foregroundColor(Theme.cream)
            Text("How much pen or trackpad pressure changes the stroke. At 0% pressure is ignored.")
                .font(.system(size: 11))
                .foregroundColor(Theme.textDim)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

struct SwatchPair: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 6)
                .fill(state.bgColor.swiftUIColor)
                .frame(width: 30, height: 30)
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.black.opacity(0.4), lineWidth: 1))
                .offset(x: 18, y: 18)
            RoundedRectangle(cornerRadius: 6)
                .fill(state.color.swiftUIColor)
                .frame(width: 30, height: 30)
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(Theme.gold, lineWidth: 2))
        }
        .frame(width: 52, height: 52, alignment: .topLeading)
    }
}

struct ColorSection: View {
    @EnvironmentObject var state: AppState

    private var fgBinding: Binding<Color> {
        Binding(get: { state.color.swiftUIColor },
                set: { state.color = RGBA($0); state.tool = .brush })
    }

    private var bgBinding: Binding<Color> {
        Binding(get: { state.bgColor.swiftUIColor },
                set: { state.bgColor = RGBA($0) })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            PanelTitle("Colors")
            HStack(spacing: 12) {
                SwatchPair()
                VStack(alignment: .leading, spacing: 6) {
                    IconButton(icon: "arrow.left.arrow.right", label: "Swap (X)") { state.swapColors() }
                    IconButton(icon: "circle.lefthalf.filled", label: "Reset (D)") { state.resetColors() }
                }
            }
            LazyVGrid(columns: Array(repeating: GridItem(.fixed(26), spacing: 6), count: 6), spacing: 6) {
                ForEach(Theme.palette, id: \.self) { hex in
                    PaletteDot(hex: hex)
                }
            }
            ColorPicker("Front color", selection: fgBinding)
                .foregroundColor(Theme.cream)
                .font(.system(size: 12, design: .rounded))
            ColorPicker("Back color", selection: bgBinding)
                .foregroundColor(Theme.cream)
                .font(.system(size: 12, design: .rounded))
        }
    }
}

struct PaletteDot: View {
    @EnvironmentObject var state: AppState
    let hex: UInt32

    var body: some View {
        let c = RGBA.hex(hex)
        let chosen = state.color == c
        Circle()
            .fill(c.swiftUIColor)
            .frame(width: 26, height: 26)
            .overlay(Circle().stroke(chosen ? Theme.gold : Color.black.opacity(0.35),
                                     lineWidth: chosen ? 3 : 1))
            .onTapGesture {
                state.color = c
                if state.tool != .eraser { state.tool = .brush }
            }
    }
}

// MARK: - Right panel (layers of this frame, paper)

struct RightPanel: View {
    @EnvironmentObject var state: AppState

    private var paperBinding: Binding<Color> {
        Binding(get: { state.data.background.swiftUIColor },
                set: { state.data.background = RGBA($0); state.markDirty() })
    }

    var body: some View {
        let layers = state.frameLayers
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 6) {
                PanelTitle("Layers \(layers.count)/\(AppState.maxLayers)")
                Spacer()
                IconButton(icon: "plus") { state.addLayer() }.help("New layer (Insert)")
                IconButton(icon: "minus") { state.deleteLayer() }.help("Delete layer (⇧⌫)")
            }
            HStack(spacing: 6) {
                IconButton(icon: "chevron.up") { state.moveLayer(up: true) }.help("Move layer up (⌘Page Up)")
                IconButton(icon: "chevron.down") { state.moveLayer(up: false) }.help("Move layer down (⌘Page Down)")
                IconButton(icon: "plus.square.on.square") { state.duplicateLayer() }.help("Duplicate layer (⌘J)")
                IconButton(icon: "xmark.square") { state.clearLayer() }.help("Clear layer (Delete)")
                Spacer()
            }
            Text("Frame \(state.currentFrame + 1)'s layers. Other frames keep their own.")
                .font(.system(size: 11))
                .foregroundColor(Theme.textDim)
                .fixedSize(horizontal: false, vertical: true)

            ScrollView {
                LazyVStack(spacing: 6) {
                    ForEach(Array(layers.reversed())) { layer in
                        LayerRow(layerID: layer.id)
                    }
                }
            }

            Divider().background(Theme.panelLight)

            PanelTitle("Paper")
            ColorPicker("Background", selection: paperBinding)
                .foregroundColor(Theme.cream)
                .font(.system(size: 12, design: .rounded))
        }
        .padding(14)
        .background(Theme.panel)
    }
}

struct LayerRow: View {
    @EnvironmentObject var state: AppState
    let layerID: UUID

    var body: some View {
        let selected = state.currentLayerID == layerID
        let visible = state.layerBinding(layerID, \.visible, fallback: true)
        let locked = state.layerBinding(layerID, \.locked, fallback: false)

        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Button { visible.wrappedValue.toggle() } label: {
                    Image(systemName: visible.wrappedValue ? "eye.fill" : "eye.slash.fill").frame(width: 18)
                }
                .buttonStyle(.plain)
                .help("Show / hide layer")

                TextField("Layer", text: state.layerBinding(layerID, \.name, fallback: ""))
                    .textFieldStyle(.plain)
                    .font(.system(size: 13, weight: .semibold, design: .rounded))

                Button { locked.wrappedValue.toggle() } label: {
                    Image(systemName: locked.wrappedValue ? "lock.fill" : "lock.open.fill").frame(width: 18)
                }
                .buttonStyle(.plain)
                .help("Lock / unlock layer")
            }
            Slider(value: state.layerBinding(layerID, \.opacity, fallback: 1), in: 0...1)
                .controlSize(.mini)
                .tint(selected ? Theme.onGold : Theme.gold)
        }
        .foregroundColor(selected ? Theme.onGold : Theme.cream)
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 9).fill(selected ? Theme.gold : Theme.panelLight))
        .contentShape(Rectangle())
        .onTapGesture { state.selectLayer(layerID) }
    }
}

// MARK: - Transport

struct TransportBar: View {
    @EnvironmentObject var state: AppState

    private var fpsBinding: Binding<Int> {
        Binding(get: { state.data.fps }, set: { state.setFPS($0) })
    }

    private var frameLabel: String {
        let n = state.currentFrame + 1
        return "Frame \(n) / \(state.data.frames.count)" + (n == 42 ? " 🍞" : "")
    }

    var body: some View {
        HStack(spacing: 8) {
            IconButton(icon: "backward.end.fill") { state.gotoFrame(0) }.help("First frame")
            IconButton(icon: "backward.frame.fill") { state.gotoFrame(state.currentFrame - 1) }.help("Previous frame (←)")
            IconButton(icon: state.isPlaying ? "pause.fill" : "play.fill", selected: state.isPlaying) {
                state.togglePlay()
            }
            .help("Play / pause (Space)")
            IconButton(icon: "forward.frame.fill") { state.gotoFrame(state.currentFrame + 1) }.help("Next frame (→)")
            IconButton(icon: "forward.end.fill") { state.gotoFrame(state.data.frames.count - 1) }.help("Last frame")
            IconButton(icon: "repeat", selected: state.loop) { state.loop.toggle() }.help("Loop playback")

            Divider().frame(height: 20)

            Text("FPS").font(.system(size: 12, weight: .semibold, design: .rounded))
            Stepper(value: fpsBinding, in: 1...60) {
                Text("\(state.data.fps)")
                    .font(.system(size: 13, weight: .bold, design: .rounded))
                    .frame(width: 26, alignment: .trailing)
            }

            Divider().frame(height: 20)

            IconButton(icon: "square.stack.3d.down.right", label: "Onion skin", selected: state.onionEnabled) {
                state.onionEnabled.toggle()
            }
            .help("Onion skin (N)")
            Stepper(value: $state.onionCount, in: 1...3) {
                Text("±\(state.onionCount)").font(.system(size: 12, design: .rounded))
            }
            .help("How many frames before and after to show")

            Spacer()

            Text(frameLabel)
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .foregroundColor(Theme.gold)
        }
        .foregroundColor(Theme.cream)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(Theme.panel)
    }
}

// MARK: - Frame strip

struct FrameStrip: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        HStack(spacing: 0) {
            VStack(spacing: 6) {
                IconButton(icon: "plus") { state.addFrame() }.help("New blank frame after this one")
                IconButton(icon: "plus.rectangle.on.rectangle") { state.duplicateFrame() }.help("Duplicate frame")
                IconButton(icon: "trash") { state.deleteFrame() }.help("Delete frame")
            }
            .padding(8)

            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: true) {
                    LazyHStack(spacing: 8) {
                        ForEach(Array(state.data.frames.enumerated()), id: \.element.id) { index, frame in
                            FrameCell(index: index, frame: frame).id(frame.id)
                        }
                    }
                    .padding(8)
                }
                .onChange(of: state.currentFrame) { _ in
                    if state.currentFrame < state.data.frames.count {
                        let id = state.data.frames[state.currentFrame].id
                        withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo(id, anchor: .center) }
                    }
                }
            }
        }
        .frame(height: 112)
        .background(Theme.bg)
    }
}

struct FrameCell: View {
    @EnvironmentObject var state: AppState
    let index: Int
    let frame: Frame
    private let thumbH: CGFloat = 58

    var body: some View {
        let selected = index == state.currentFrame
        let aspect = CGFloat(state.data.width) / CGFloat(max(1, state.data.height))
        let w = min(120, max(34, thumbH * aspect))

        VStack(spacing: 3) {
            ZStack {
                Rectangle().fill(state.data.background.swiftUIColor)
                if let img = Renderer.thumbnail(frame: frame, data: state.data, height: thumbH) {
                    Image(nsImage: img)
                        .resizable()
                        .interpolation(.high)
                        .aspectRatio(contentMode: .fit)
                }
            }
            .frame(width: w, height: thumbH)
            .clipShape(RoundedRectangle(cornerRadius: 5))
            .overlay(RoundedRectangle(cornerRadius: 5)
                .stroke(selected ? Theme.gold : Theme.panelLight, lineWidth: selected ? 3 : 1))

            Text("\(index + 1)")
                .font(.system(size: 11, weight: selected ? .heavy : .regular, design: .rounded))
                .foregroundColor(selected ? Theme.gold : Theme.textDim)
        }
        .contentShape(Rectangle())
        .onTapGesture { state.gotoFrame(index) }
        .contextMenu {
            Button("New blank frame after") { state.gotoFrame(index); state.addFrame() }
            Button("Duplicate") { state.gotoFrame(index); state.duplicateFrame() }
            Button("Copy") { state.gotoFrame(index); state.copyFrame() }
            Button("Paste after") { state.gotoFrame(index); state.pasteFrame() }
                .disabled(!state.hasClipboard)
            Divider()
            Button("Clear drawing") { state.gotoFrame(index); state.clearFrame() }
            Button("Delete") { state.gotoFrame(index); state.deleteFrame() }
        }
    }
}

// MARK: - Status bar

struct StatusBar: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        HStack {
            Text(state.status)
                .font(.system(size: 12, design: .rounded))
                .foregroundColor(Theme.cream)
                .lineLimit(1)
            Spacer()
            Text("\(state.data.width)×\(state.data.height) · \(state.data.fps) fps · \(state.data.frames.count) frames")
                .font(.system(size: 12, design: .rounded))
                .foregroundColor(Theme.textDim)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 5)
        .background(Theme.kind == .light ? Theme.panelLight : Color.black.opacity(0.25))
    }
}

// MARK: - Sheets / overlays

struct NewProjectSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    @StateObject private var form = NewProjectModel()

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 10) {
                BunLogo(size: 52)
                Text("New dough")
                    .font(.system(size: 22, weight: .heavy, design: .rounded))
            }
            Picker("Canvas size", selection: $form.selected) {
                ForEach(Presets.all) { p in
                    Text("\(p.name) (\(p.w)×\(p.h))").tag(p.id)
                }
            }
            .pickerStyle(.radioGroup)

            Stepper("Frames per second: \(form.fps)", value: $form.fps, in: 1...60)

            HStack {
                Spacer()
                Button("Cancel") { dismiss() }
                Button("Create") {
                    if let p = Presets.all.first(where: { $0.id == form.selected }) {
                        state.newProject(width: p.w, height: p.h, fps: form.fps)
                    }
                    dismiss()
                }
                .keyboardShortcut(.defaultAction)
            }
        }
        .foregroundColor(Theme.cream)
        .padding(24)
        .frame(width: 420)
        .background(Theme.bg)
    }
}

struct ExportOverlay: View {
    let progress: Double
    @EnvironmentObject var state: AppState
    @StateObject private var beat = PulseModel()

    var body: some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
            VStack(spacing: 14) {
                BunLogo(size: 90)
                    .scaleEffect(beat.pulse ? 1.12 : 0.94)
                    .animation(.easeInOut(duration: 0.6).repeatForever(autoreverses: true), value: beat.pulse)
                Text(state.exportLabel)
                    .font(.system(size: 16, weight: .bold, design: .rounded))
                    .foregroundColor(Theme.cream)
                ProgressView(value: progress)
                    .tint(Theme.gold)
                    .frame(width: 240)
                Text("\(Int(progress * 100))%")
                    .font(.system(size: 12, design: .rounded))
                    .foregroundColor(Theme.textDim)
            }
            .padding(28)
            .background(RoundedRectangle(cornerRadius: 16).fill(Theme.panel))
        }
        .onAppear { beat.pulse = true }
    }
}
