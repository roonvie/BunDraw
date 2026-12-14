import Foundation
import CoreGraphics
import SwiftUI
import AppKit

/// Every frame gets a globally unique "revision" whenever its content changes,
/// so the render cache can never serve a stale image (even after undo/redo).
enum RevCounter {
    private static var value = 0
    static func bump() -> Int {
        value += 1
        return value
    }
}

struct RGBA: Codable, Equatable, Hashable {
    var r: Double
    var g: Double
    var b: Double
    var a: Double = 1

    static func hex(_ v: UInt32) -> RGBA {
        RGBA(r: Double((v >> 16) & 0xFF) / 255,
             g: Double((v >> 8) & 0xFF) / 255,
             b: Double(v & 0xFF) / 255)
    }

    var cgColor: CGColor {
        CGColor(srgbRed: CGFloat(r), green: CGFloat(g), blue: CGFloat(b), alpha: CGFloat(a))
    }

    var swiftUIColor: Color {
        Color(.sRGB, red: r, green: g, blue: b, opacity: a)
    }

    var key: String {
        "\(Int(r * 255)),\(Int(g * 255)),\(Int(b * 255)),\(Int(a * 255))"
    }
}

extension RGBA {
    init(_ color: Color) {
        let ns = NSColor(color).usingColorSpace(.sRGB) ?? NSColor.black
        self.init(r: Double(ns.redComponent),
                  g: Double(ns.greenComponent),
                  b: Double(ns.blueComponent),
                  a: Double(ns.alphaComponent))
    }
}

struct StrokePoint: Equatable {
    var x: Float
    var y: Float
    var pressure: Float
}

struct Stroke: Identifiable, Codable, Equatable {
    var id = UUID()
    var points: [StrokePoint]
    var color: RGBA
    var size: Double
    var opacity: Double
    var brush: BrushKind
    /// Pressure sensitivity that was active when this stroke was drawn (0...1).
    var sensitivity: Double

    var isEraser: Bool { brush.spec.isEraser }

    init(points: [StrokePoint], color: RGBA, size: Double, opacity: Double, brush: BrushKind, sensitivity: Double) {
        self.points = points
        self.color = color
        self.size = size
        self.opacity = opacity
        self.brush = brush
        self.sensitivity = sensitivity
    }

    enum CodingKeys: String, CodingKey {
        case id, points, color, size, opacity, brush, sensitivity
    }

    // Points are stored as a flat [x, y, pressure, x, y, pressure, ...] array to keep project files small.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(UUID.self, forKey: .id)
        let flat = try c.decode([Float].self, forKey: .points)
        points = stride(from: 0, to: flat.count - 2, by: 3).map {
            StrokePoint(x: flat[$0], y: flat[$0 + 1], pressure: flat[$0 + 2])
        }
        color = try c.decode(RGBA.self, forKey: .color)
        size = try c.decode(Double.self, forKey: .size)
        opacity = try c.decode(Double.self, forKey: .opacity)
        brush = try c.decodeIfPresent(BrushKind.self, forKey: .brush) ?? .roundBrush
        sensitivity = try c.decode(Double.self, forKey: .sensitivity)
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        var flat: [Float] = []
        flat.reserveCapacity(points.count * 3)
        for p in points {
            flat.append(p.x)
            flat.append(p.y)
            flat.append(p.pressure)
        }
        try c.encode(flat, forKey: .points)
        try c.encode(color, forKey: .color)
        try c.encode(size, forKey: .size)
        try c.encode(opacity, forKey: .opacity)
        try c.encode(brush, forKey: .brush)
        try c.encode(sensitivity, forKey: .sensitivity)
    }
}

struct LayerInfo: Identifiable, Codable, Equatable {
    var id = UUID()
    var name: String
    var visible = true
    var opacity: Double = 1
    var locked = false
}

/// A frame owns its own layers. A layer you add to one frame does not exist in the others.
struct Frame: Identifiable, Codable, Equatable {
    var id = UUID()
    var layers: [LayerInfo] = [LayerInfo(name: "Dough")]
    /// Strokes keyed by layer id.
    var strokes: [UUID: [Stroke]] = [:]
    /// Not saved. Changes whenever the drawing changes.
    var rev: Int = RevCounter.bump()

    enum CodingKeys: String, CodingKey {
        case id, layers, strokes
    }

    var isEmpty: Bool {
        strokes.values.allSatisfy { $0.isEmpty }
    }
}

struct ProjectData: Codable, Equatable {
    var version = 2
    var name: String
    var width: Int
    var height: Int
    var fps: Int
    var background: RGBA
    var frames: [Frame]
}
