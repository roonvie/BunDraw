import SwiftUI
import AppKit

@main
struct BunDrawApp: App {
    @StateObject private var state = AppState()

    init() {
        NSApplication.shared.setActivationPolicy(.regular)
        // Dock icon, even when launched straight from `swift run`.
        if let icon = LogoAssets.appIcon {
            NSApplication.shared.applicationIconImage = icon
        }
    }

    var body: some Scene {
        Window("Bun Draw", id: "main") {
            ContentView()
                .environmentObject(state)
                .navigationTitle(state.windowTitle)
                .preferredColorScheme(state.appearance.preferredScheme)
        }
        .defaultSize(width: 1380, height: 880)
        .commands { BunCommands(state: state) }
    }
}

struct BunCommands: Commands {
    @ObservedObject var state: AppState

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New Project…") { state.showNewProject = true }
                .keyboardShortcut("n")
            Button("Open…") { state.openProject() }
                .keyboardShortcut("o")
            Button("Home Screen") { state.goHome() }
            Divider()
            Button("Save") { state.save() }
                .keyboardShortcut("s")
            Button("Save As…") { state.saveAs() }
                .keyboardShortcut("s", modifiers: [.command, .shift])
            Divider()
            Menu("Export") {
                Button("MP4 Video…  (F5)") { state.export(.mp4) }
                Button("Animated GIF…") { state.export(.gif) }
                Button("PNG Sequence…") { state.export(.png) }
            }
        }

        CommandGroup(replacing: .undoRedo) {
            Button("Undo") { state.undo() }
                .keyboardShortcut("z")
                .disabled(!state.canUndo)
            Button("Redo") { state.redo() }
                .keyboardShortcut("z", modifiers: [.command, .shift])
                .disabled(!state.canRedo)
        }

        CommandMenu("Layers") {
            Button("New Layer  (Insert)") { state.addLayer() }
            Button("Duplicate Layer") { state.duplicateLayer() }
                .keyboardShortcut("j")
            Button("Delete Layer") { state.deleteLayer() }
                .keyboardShortcut(.delete, modifiers: .shift)
            Button("Clear Layer") { state.clearLayer() }
            Divider()
            Button("Select Layer Above  (Page Up)") { state.selectNeighborLayer(up: true) }
            Button("Select Layer Below  (Page Down)") { state.selectNeighborLayer(up: false) }
            Button("Move Layer Up  (⌘ Page Up)") { state.moveLayer(up: true) }
            Button("Move Layer Down  (⌘ Page Down)") { state.moveLayer(up: false) }
        }

        CommandMenu("Frames") {
            Button("New Frame") { state.addFrame() }
                .keyboardShortcut(.return, modifiers: .command)
            Button("Duplicate Frame") { state.duplicateFrame() }
                .keyboardShortcut("d", modifiers: [.command, .shift])
            Button("Delete Frame") { state.deleteFrame() }
                .keyboardShortcut(.delete, modifiers: .command)
            Button("Clear Drawing") { state.clearFrame() }
            Divider()
            Button("Copy Frame") { state.copyFrame() }
                .keyboardShortcut("c", modifiers: [.command, .option])
            Button("Paste Frame") { state.pasteFrame() }
                .keyboardShortcut("v", modifiers: [.command, .option])
                .disabled(!state.hasClipboard)
            Divider()
            Button(state.isPlaying ? "Pause  (Space)" : "Play  (Space)") { state.togglePlay() }
        }

        CommandGroup(replacing: .help) {
            Button("Bake Some Buns 🍞") { state.bakeBuns(secret: false) }
                .keyboardShortcut("b", modifiers: [.command, .option])
        }
    }
}
