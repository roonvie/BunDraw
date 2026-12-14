import Foundation
import CoreGraphics

/// How a single "dab" of a brush is painted. A stroke is made by stamping dabs along the pen path.
enum DabStyle {
    case hard       // solid round dot
    case ellipse    // solid rotated ellipse (flat / chisel tips)
    case soft       // radial gradient (airbrush, soft edges)
    case speckle    // grainy scatter of tiny dots (pencil, charcoal, chalk)
    case bristle    // parallel streaks, like paint bristles
    case spray      // random fine dots
    case splatter   // big random blobs and flecks
}

struct BrushSpec {
    var name: String
    var icon: String
    var style: DabStyle

    var sizeScale: Double = 1        // multiplies the size slider
    var spacing: Double = 0.1        // distance between dabs, as a fraction of the diameter
    var hardness: Double = 1         // soft brushes: 0 = fuzzy, 1 = hard edge
    var flow: Double = 1             // opacity of each dab
    var pressureSize: Double = 0     // how much pressure changes the size (before the global slider)
    var pressureFlow: Double = 0     // how much pressure changes the opacity
    var scatter: Double = 0          // random position jitter (fraction of diameter)
    var sizeJitter: Double = 0
    var flowJitter: Double = 0
    var angle: Double = 0            // degrees, ellipse tips
    var roundness: Double = 1        // ellipse tips: 1 = round, small = flat
    var density: Double = 1          // speckle / spray amount
    var dotScale: Double = 0.1       // speckle / bristle dot size relative to diameter
    var bristles: Int = 0
    var strokeAlpha: Double = 1      // whole-stroke opacity (so overlaps don't build up)
    var multiply = false             // highlighter-style blending
    var isEraser = false
}

private func make(_ name: String, _ icon: String, _ style: DabStyle,
                  _ tweak: (inout BrushSpec) -> Void) -> BrushSpec {
    var s = BrushSpec(name: name, icon: icon, style: style)
    tweak(&s)
    return s
}

enum BrushKind: String, Codable, CaseIterable, Identifiable {
    // Pencils
    case hbPencil, softPencil, mechanicalPencil, colorPencil
    // Dry media
    case charcoal, chalk, crayon, pastel
    // Pens
    case inkPen, technicalPen, calligraphy, brushPen, fineliner
    // Markers
    case marker, highlighter, feltTip
    // Paint
    case roundBrush, softBrush, flatBrush, bristleBrush, oilPaint, watercolor, acrylic, dryBrush, sumiInk
    // Sprays and textures
    case airbrush, sprayPaint, splatter, sponge, dottedPen
    // Erasers
    case hardEraser, softEraser, pencilEraser

    var id: String { rawValue }

    static var paintBrushes: [BrushKind] { allCases.filter { !$0.spec.isEraser } }
    static var erasers: [BrushKind] { allCases.filter { $0.spec.isEraser } }

    var spec: BrushSpec {
        switch self {
        case .hbPencil:
            return make("HB Pencil", "✏️", .speckle) { s in
                s.sizeScale = 0.55; s.spacing = 0.15; s.flow = 0.85
                s.pressureSize = 0.35; s.pressureFlow = 0.7; s.density = 0.8; s.dotScale = 0.12
            }
        case .softPencil:
            return make("6B Pencil", "🖊️", .speckle) { s in
                s.sizeScale = 0.9; s.spacing = 0.14; s.flow = 0.7
                s.pressureSize = 0.5; s.pressureFlow = 1; s.density = 1; s.dotScale = 0.1; s.scatter = 0.04
            }
        case .mechanicalPencil:
            return make("Mechanical", "📏", .hard) { s in
                s.sizeScale = 0.3; s.spacing = 0.12; s.flow = 0.95
                s.pressureSize = 0.15; s.pressureFlow = 0.4
            }
        case .colorPencil:
            return make("Color Pencil", "🖍️", .speckle) { s in
                s.sizeScale = 0.75; s.spacing = 0.13; s.flow = 0.75
                s.pressureSize = 0.3; s.pressureFlow = 0.8; s.density = 1; s.dotScale = 0.1
            }
        case .charcoal:
            return make("Charcoal", "⬛", .speckle) { s in
                s.sizeScale = 1.7; s.spacing = 0.12; s.flow = 0.6
                s.pressureSize = 0.5; s.pressureFlow = 0.9; s.density = 1.1; s.dotScale = 0.08
                s.scatter = 0.12; s.sizeJitter = 0.15; s.flowJitter = 0.4
            }
        case .chalk:
            return make("Chalk", "🧂", .speckle) { s in
                s.sizeScale = 1.3; s.spacing = 0.15; s.flow = 0.8; s.pressureFlow = 0.6
                s.density = 0.8; s.dotScale = 0.14; s.scatter = 0.05; s.flowJitter = 0.3
            }
        case .crayon:
            return make("Wax Crayon", "🖍", .speckle) { s in
                s.sizeScale = 1.2; s.spacing = 0.12; s.flow = 0.9; s.pressureFlow = 0.5
                s.density = 1.2; s.dotScale = 0.11; s.flowJitter = 0.35
            }
        case .pastel:
            return make("Soft Pastel", "🎨", .speckle) { s in
                s.sizeScale = 2; s.spacing = 0.12; s.flow = 0.65; s.pressureFlow = 0.8
                s.density = 0.9; s.dotScale = 0.09; s.scatter = 0.08
            }
        case .inkPen:
            return make("Ink Pen", "🖋️", .hard) { s in
                s.sizeScale = 0.8; s.spacing = 0.06; s.pressureSize = 1
            }
        case .technicalPen:
            return make("Technical Pen", "📐", .hard) { s in
                s.sizeScale = 0.6; s.spacing = 0.08
            }
        case .calligraphy:
            return make("Calligraphy", "🪶", .ellipse) { s in
                s.sizeScale = 1.6; s.spacing = 0.05; s.angle = 35; s.roundness = 0.22; s.pressureSize = 0.4
            }
        case .brushPen:
            return make("Brush Pen", "🖌️", .hard) { s in
                s.sizeScale = 1.3; s.spacing = 0.05; s.pressureSize = 1
            }
        case .fineliner:
            return make("Fineliner", "🔹", .hard) { s in
                s.sizeScale = 0.45; s.spacing = 0.08
            }
        case .marker:
            return make("Marker", "🔶", .ellipse) { s in
                s.sizeScale = 1.6; s.spacing = 0.06; s.angle = -30; s.roundness = 0.6; s.strokeAlpha = 0.9
            }
        case .highlighter:
            return make("Highlighter", "🟨", .ellipse) { s in
                s.sizeScale = 2.6; s.spacing = 0.06; s.angle = 0; s.roundness = 0.35
                s.strokeAlpha = 0.4; s.multiply = true
            }
        case .feltTip:
            return make("Felt Tip", "🔸", .hard) { s in
                s.sizeScale = 1.1; s.spacing = 0.07; s.pressureSize = 0.1; s.strokeAlpha = 0.95
            }
        case .roundBrush:
            return make("Round Brush", "🍞", .soft) { s in
                s.sizeScale = 1.2; s.spacing = 0.07; s.hardness = 0.75; s.flow = 0.9
                s.pressureSize = 0.8; s.pressureFlow = 0.3
            }
        case .softBrush:
            return make("Soft Brush", "☁️", .soft) { s in
                s.sizeScale = 1.8; s.spacing = 0.08; s.hardness = 0.1; s.flow = 0.45
                s.pressureSize = 0.5; s.pressureFlow = 0.7
            }
        case .flatBrush:
            return make("Flat Brush", "▬", .ellipse) { s in
                s.sizeScale = 1.6; s.spacing = 0.06; s.angle = 25; s.roundness = 0.4; s.pressureSize = 0.5
            }
        case .bristleBrush:
            return make("Bristle Brush", "🧹", .bristle) { s in
                s.sizeScale = 1.5; s.spacing = 0.07; s.flow = 0.85; s.pressureSize = 0.5
                s.bristles = 16; s.dotScale = 0.045; s.flowJitter = 0.3
            }
        case .oilPaint:
            return make("Oil Paint", "🫒", .bristle) { s in
                s.sizeScale = 1.9; s.spacing = 0.06; s.flow = 0.95; s.pressureSize = 0.4
                s.bristles = 26; s.dotScale = 0.06; s.flowJitter = 0.35
            }
        case .watercolor:
            return make("Watercolor", "💧", .soft) { s in
                s.sizeScale = 2; s.spacing = 0.08; s.hardness = 0.45; s.flow = 0.22
                s.pressureSize = 0.3; s.pressureFlow = 0.7; s.sizeJitter = 0.1; s.flowJitter = 0.3
                s.strokeAlpha = 0.8
            }
        case .acrylic:
            return make("Acrylic", "🎭", .bristle) { s in
                s.sizeScale = 1.4; s.spacing = 0.06; s.pressureSize = 0.4
                s.bristles = 10; s.dotScale = 0.08
            }
        case .dryBrush:
            return make("Dry Brush", "🌾", .bristle) { s in
                s.sizeScale = 1.7; s.spacing = 0.06; s.flow = 0.55; s.pressureFlow = 0.8
                s.bristles = 14; s.dotScale = 0.035; s.flowJitter = 0.6
            }
        case .sumiInk:
            return make("Sumi Ink", "🈶", .soft) { s in
                s.sizeScale = 1.4; s.spacing = 0.05; s.hardness = 0.85; s.flow = 0.95
                s.pressureSize = 1; s.strokeAlpha = 0.92
            }
        case .airbrush:
            return make("Airbrush", "💨", .soft) { s in
                s.sizeScale = 3; s.spacing = 0.05; s.hardness = 0; s.flow = 0.1
                s.pressureSize = 0.2; s.pressureFlow = 1
            }
        case .sprayPaint:
            return make("Spray Paint", "🎯", .spray) { s in
                s.sizeScale = 3; s.spacing = 0.25; s.flow = 0.9; s.pressureFlow = 0.4; s.density = 1.1
            }
        case .splatter:
            return make("Splatter", "💥", .splatter) { s in
                s.sizeScale = 3; s.spacing = 1.2; s.flow = 0.95; s.scatter = 0.3; s.sizeJitter = 0.5
            }
        case .sponge:
            return make("Sponge", "🧽", .speckle) { s in
                s.sizeScale = 2; s.spacing = 0.35; s.flow = 0.85; s.density = 1; s.dotScale = 0.2
                s.scatter = 0.25; s.sizeJitter = 0.25; s.flowJitter = 0.4
            }
        case .dottedPen:
            return make("Dotted Pen", "⚫", .hard) { s in
                s.sizeScale = 0.8; s.spacing = 1.8
            }
        case .hardEraser:
            return make("Hard Eraser", "🧼", .hard) { s in
                s.spacing = 0.08; s.isEraser = true
            }
        case .softEraser:
            return make("Soft Eraser", "🫧", .soft) { s in
                s.sizeScale = 1.2; s.spacing = 0.08; s.hardness = 0.2; s.flow = 0.6; s.isEraser = true
            }
        case .pencilEraser:
            return make("Grain Eraser", "🩹", .speckle) { s in
                s.spacing = 0.12; s.flow = 0.9; s.density = 1.2; s.dotScale = 0.12; s.isEraser = true
            }
        }
    }
}
