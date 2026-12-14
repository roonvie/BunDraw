import SwiftUI
import AppKit

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }
}

/// The three concrete looks. ("System" picks Light or Dark to match the Mac.)
enum ThemeKind: Hashable {
    case bread
    case light
    case dark
}

struct ThemeColors {
    let bg: Color          // window background
    let panel: Color       // side panels and bars
    let panelLight: Color  // buttons and cards sitting on a panel
    let crust: Color       // primary buttons
    let tan: Color         // small headings
    let cream: Color       // main text
    let textDim: Color     // secondary text
    let gold: Color        // accent / selection
    let danger: Color
    let workspace: NSColor // area around the paper
}

extension ThemeColors {
    /// The original look: everything is some shade of bread.
    static let bread = ThemeColors(
        bg: Color(hex: 0x33200F),
        panel: Color(hex: 0x4A2C17),
        panelLight: Color(hex: 0x62401F),
        crust: Color(hex: 0x8B5A2B),
        tan: Color(hex: 0xD9A066),
        cream: Color(hex: 0xF6E3C1),
        textDim: Color(hex: 0xC7A27C),
        gold: Color(hex: 0xFFC857),
        danger: Color(hex: 0xE5533D),
        workspace: NSColor(srgbRed: 0.13, green: 0.075, blue: 0.04, alpha: 1))

    /// Warm cream panels, dark brown text.
    static let light = ThemeColors(
        bg: Color(hex: 0xF3EBDD),
        panel: Color(hex: 0xFBF6EC),
        panelLight: Color(hex: 0xEADFCB),
        crust: Color(hex: 0xE2B27A),
        tan: Color(hex: 0x8B5A2B),
        cream: Color(hex: 0x3A2410),
        textDim: Color(hex: 0x86694C),
        gold: Color(hex: 0xFFC857),
        danger: Color(hex: 0xC8402B),
        workspace: NSColor(srgbRed: 0.85, green: 0.82, blue: 0.77, alpha: 1))

    /// Neutral charcoal with the same butter-gold accent.
    static let dark = ThemeColors(
        bg: Color(hex: 0x141414),
        panel: Color(hex: 0x212121),
        panelLight: Color(hex: 0x333333),
        crust: Color(hex: 0x7A5230),
        tan: Color(hex: 0xC9A77C),
        cream: Color(hex: 0xEDEDED),
        textDim: Color(hex: 0x9A9A9A),
        gold: Color(hex: 0xFFC857),
        danger: Color(hex: 0xE5533D),
        workspace: NSColor(srgbRed: 0.085, green: 0.085, blue: 0.085, alpha: 1))
}

/// Colors used everywhere in the app. Reads whichever look is currently applied.
enum Theme {
    static var kind: ThemeKind = .bread

    static func apply(_ k: ThemeKind) {
        kind = k
    }

    static func colors(for k: ThemeKind) -> ThemeColors {
        switch k {
        case .bread: return .bread
        case .light: return .light
        case .dark: return .dark
        }
    }

    static var current: ThemeColors { colors(for: kind) }

    static var bg: Color { current.bg }
    static var panel: Color { current.panel }
    static var panelLight: Color { current.panelLight }
    static var crust: Color { current.crust }
    static var tan: Color { current.tan }
    static var cream: Color { current.cream }
    static var textDim: Color { current.textDim }
    static var gold: Color { current.gold }
    static var danger: Color { current.danger }
    static var workspace: NSColor { current.workspace }

    /// Text on top of the gold accent (always dark, in every mode).
    static let onGold = Color(hex: 0x33200F)

    static let onionPrev = RGBA.hex(0xE5533D)
    static let onionNext = RGBA.hex(0x4C9A4A)

    static let palette: [UInt32] = [
        0x2B1810, 0x4A2C17, 0x6B3F1D, 0x8B5A2B, 0xB0773B, 0xD9A066,
        0xF0C98D, 0xF6E3C1, 0xFFF8E7, 0xFFC857, 0xE5533D, 0x8E2C2C,
        0x4C9A4A, 0x2E5E4E, 0x3F6EA8, 0x7A4E9C, 0x111111, 0xFFFFFF
    ]
}
