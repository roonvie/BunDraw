import Foundation
import CoreGraphics
import AppKit

final class ImageBox {
    let image: CGImage
    init(_ image: CGImage) { self.image = image }
}

/// Tiny deterministic random generator, so a stroke always renders exactly the same way.
struct RNG {
    var s: UInt64

    init(seed: UInt64) {
        s = seed == 0 ? 0x9E3779B97F4A7C15 : seed
    }

    mutating func next() -> UInt64 {
        s = s &+ 0x9E3779B97F4A7C15
        var z = s
        z = (z ^ (z >> 30)) &* 0xBF58476D1CE4E5B9
        z = (z ^ (z >> 27)) &* 0x94D049BB133111EB
        return z ^ (z >> 31)
    }

    /// Uniform in 0..<1
    mutating func unit() -> CGFloat {
        CGFloat(next() >> 11) / 9007199254740992.0
    }
}

struct PathPoint {
    var p: CGPoint
    var pr: CGFloat
}

/// Everything needed to keep stamping a stroke piece by piece.
struct StampState {
    var dist: CGFloat = 0
    var nextAt: CGFloat = 0
    var rng: RNG
    var dir: CGFloat = 0
    var dabs = 0
    var color: CGColor
    var gradient: CGGradient?
    var bristleU: [CGFloat] = []
    var bristleA: [CGFloat] = []
    var bristleR: [CGFloat] = []
}

/// A transparent bitmap that a stroke is painted into while the pen is still down.
final class LiveBuffer {
    let ctx: CGContext
    let scale: CGFloat
    let pixelW: Int
    let pixelH: Int
    private var state: StampState
    private var last: PathPoint?

    init?(stroke: Stroke, spec: BrushSpec, width: Int, height: Int, scale: CGFloat) {
        let pw = max(1, Int(ceil(CGFloat(width) * scale)))
        let ph = max(1, Int(ceil(CGFloat(height) * scale)))
        guard let c = Renderer.makeBitmapContext(pw, ph) else { return nil }
        c.translateBy(x: 0, y: CGFloat(ph))
        c.scaleBy(x: scale, y: -scale)
        ctx = c
        self.scale = scale
        pixelW = pw
        pixelH = ph
        state = Renderer.makeState(for: stroke, spec: spec)
    }

    func add(_ pt: PathPoint, stroke: Stroke, spec: BrushSpec) {
        if let l = last {
            Renderer.stampSegment(from: l, to: pt, stroke: stroke, spec: spec, st: &state, ctx: ctx)
        } else {
            Renderer.firstDab(pt, stroke: stroke, spec: spec, st: &state, ctx: ctx)
        }
        last = pt
    }

    /// Where the bitmap goes, in canvas (model) coordinates.
    var rect: CGRect {
        CGRect(x: 0, y: 0, width: CGFloat(pixelW) / scale, height: CGFloat(pixelH) / scale)
    }

    func image() -> CGImage? { ctx.makeImage() }
}

/// Draws vector strokes with a dab-stamping brush engine. Canvas ("model") space has its origin at the
/// top-left and y pointing down; callers set up the CTM accordingly.
enum Renderer {
    static let sRGB: CGColorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

    private static let cache: NSCache<NSString, ImageBox> = {
        let c = NSCache<NSString, ImageBox>()
        c.totalCostLimit = 600 * 1024 * 1024
        return c
    }()

    /// Resolution used for the on-screen canvas (sharper than 1:1 on Retina screens).
    static func editScale(width: Int, height: Int) -> CGFloat {
        let m = CGFloat(max(width, height, 1))
        return max(0.75, min(2, 2600 / m))
    }

    static func makeBitmapContext(_ w: Int, _ h: Int) -> CGContext? {
        guard let ctx = CGContext(data: nil,
                                  width: w,
                                  height: h,
                                  bitsPerComponent: 8,
                                  bytesPerRow: 0,
                                  space: sRGB,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        ctx.interpolationQuality = .high
        ctx.setAllowsAntialiasing(true)
        ctx.setShouldAntialias(true)
        return ctx
    }

    // MARK: - Brush math

    /// Diameter at a given pressure. The global pressure-sensitivity setting scales how much pressure matters.
    static func diameter(_ s: Stroke, _ spec: BrushSpec, _ pressure: CGFloat) -> CGFloat {
        let sens = CGFloat(min(1, max(0, s.sensitivity)) * spec.pressureSize)
        let p = min(1, max(0.08, pressure))
        let f = (1 - sens) + sens * p
        return max(0.6, CGFloat(s.size * spec.sizeScale) * f)
    }

    static func flowAmount(_ s: Stroke, _ spec: BrushSpec, _ pressure: CGFloat) -> CGFloat {
        let sens = CGFloat(min(1, max(0, s.sensitivity)) * spec.pressureFlow)
        let p = min(1, max(0.05, pressure))
        let f = (1 - sens) + sens * p
        return CGFloat(spec.flow) * f
    }

    static func seed(for id: UUID) -> UInt64 {
        let bytes = withUnsafeBytes(of: id.uuid) { Array($0) }
        var h: UInt64 = 1469598103934665603
        for b in bytes {
            h = (h ^ UInt64(b)) &* 1099511628211
        }
        return h
    }

    static func makeState(for s: Stroke, spec: BrushSpec) -> StampState {
        let color: CGColor = spec.isEraser ? CGColor(gray: 0, alpha: 1) : s.color.cgColor
        var grad: CGGradient?
        if spec.style == .soft {
            let base = spec.isEraser ? RGBA(r: 0, g: 0, b: 0) : s.color
            let c1 = CGColor(srgbRed: CGFloat(base.r), green: CGFloat(base.g), blue: CGFloat(base.b), alpha: 1)
            let c0 = CGColor(srgbRed: CGFloat(base.r), green: CGFloat(base.g), blue: CGFloat(base.b), alpha: 0)
            let h = CGFloat(min(0.98, max(0, spec.hardness)))
            grad = CGGradient(colorsSpace: sRGB, colors: [c1, c1, c0] as CFArray, locations: [0, h, 1])
        }
        var st = StampState(rng: RNG(seed: seed(for: s.id)), color: color, gradient: grad)
        if spec.style == .bristle && spec.bristles > 0 {
            let n = spec.bristles
            for i in 0..<n {
                let u = -1 + 2 * (CGFloat(i) + 0.1 + st.rng.unit() * 0.8) / CGFloat(n)
                st.bristleU.append(u)
                st.bristleA.append(0.55 + 0.45 * st.rng.unit())
                st.bristleR.append(0.7 + 0.8 * st.rng.unit())
            }
        }
        return st
    }

    private static func dot(_ ctx: CGContext, _ x: CGFloat, _ y: CGFloat, _ r: CGFloat) {
        ctx.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
    }

    /// Paints one dab of the brush.
    static func placeDab(_ ctx: CGContext, _ spec: BrushSpec, center: CGPoint, diameter dIn: CGFloat,
                         flow flowIn: CGFloat, _ st: inout StampState) {
        var d = dIn
        var flow = flowIn
        var c = center

        if spec.sizeJitter > 0 {
            d *= 1 + (st.rng.unit() * 2 - 1) * CGFloat(spec.sizeJitter)
        }
        if spec.flowJitter > 0 {
            flow *= 1 - st.rng.unit() * CGFloat(spec.flowJitter)
        }
        if spec.scatter > 0 {
            c.x += (st.rng.unit() * 2 - 1) * d * CGFloat(spec.scatter)
            c.y += (st.rng.unit() * 2 - 1) * d * CGFloat(spec.scatter)
        }
        d = max(0.5, d)
        flow = min(1, max(0.01, flow))

        ctx.setFillColor(st.color)

        switch spec.style {
        case .hard:
            ctx.setAlpha(flow)
            dot(ctx, c.x, c.y, d / 2)

        case .ellipse:
            ctx.saveGState()
            ctx.setAlpha(flow)
            ctx.translateBy(x: c.x, y: c.y)
            ctx.rotate(by: CGFloat(spec.angle) * .pi / 180)
            let h = max(0.5, d * CGFloat(spec.roundness))
            ctx.fillEllipse(in: CGRect(x: -d / 2, y: -h / 2, width: d, height: h))
            ctx.restoreGState()

        case .soft:
            if let g = st.gradient {
                ctx.saveGState()
                ctx.setAlpha(flow)
                ctx.translateBy(x: c.x, y: c.y)
                ctx.scaleBy(x: d / 2, y: d / 2)
                ctx.drawRadialGradient(g, startCenter: .zero, startRadius: 0,
                                       endCenter: .zero, endRadius: 1, options: [])
                ctx.restoreGState()
            } else {
                ctx.setAlpha(flow)
                dot(ctx, c.x, c.y, d / 2)
            }

        case .speckle:
            let dr = max(0.4, d * CGFloat(spec.dotScale))
            let ratio = d / dr
            let n = min(140, max(2, Int(CGFloat(spec.density) * ratio * ratio * 0.25)))
            for _ in 0..<n {
                let ang = st.rng.unit() * 2 * .pi
                let r = (d / 2) * st.rng.unit().squareRoot()
                let rad = dr * (0.5 + st.rng.unit() * 0.8)
                ctx.setAlpha(flow * (0.35 + 0.65 * st.rng.unit()))
                dot(ctx, c.x + cos(ang) * r, c.y + sin(ang) * r, rad)
            }

        case .bristle:
            let perp = st.dir + .pi / 2
            let ox = cos(perp)
            let oy = sin(perp)
            for i in 0..<st.bristleU.count {
                let off = st.bristleU[i] * d / 2
                let rad = max(0.4, d * CGFloat(spec.dotScale) * st.bristleR[i])
                ctx.setAlpha(flow * st.bristleA[i])
                dot(ctx, c.x + ox * off, c.y + oy * off, rad)
            }

        case .spray:
            let n = min(160, max(3, Int(CGFloat(spec.density) * d * 0.8)))
            let rad = max(0.35, d * 0.015)
            for _ in 0..<n {
                let ang = st.rng.unit() * 2 * .pi
                let r = (d / 2) * st.rng.unit()
                ctx.setAlpha(flow * (0.5 + 0.5 * st.rng.unit()))
                dot(ctx, c.x + cos(ang) * r, c.y + sin(ang) * r, rad)
            }

        case .splatter:
            ctx.setAlpha(flow)
            dot(ctx, c.x, c.y, d * (0.08 + 0.1 * st.rng.unit()))
            for _ in 0..<8 {
                let ang = st.rng.unit() * 2 * .pi
                let r = d * 0.6 * st.rng.unit()
                let q = st.rng.unit()
                ctx.setAlpha(flow * (0.6 + 0.4 * st.rng.unit()))
                dot(ctx, c.x + cos(ang) * r, c.y + sin(ang) * r, max(0.4, d * (0.012 + 0.06 * q * q)))
            }
        }
    }

    static func firstDab(_ pt: PathPoint, stroke s: Stroke, spec: BrushSpec, st: inout StampState, ctx: CGContext) {
        let d = diameter(s, spec, pt.pr)
        placeDab(ctx, spec, center: pt.p, diameter: d, flow: flowAmount(s, spec, pt.pr), &st)
        st.nextAt = max(0.5, d * CGFloat(spec.spacing))
        st.dabs += 1
    }

    /// Stamps dabs along one straight piece of the path.
    static func stampSegment(from a: PathPoint, to b: PathPoint, stroke s: Stroke, spec: BrushSpec,
                             st: inout StampState, ctx: CGContext) {
        let dx = b.p.x - a.p.x
        let dy = b.p.y - a.p.y
        let seg = hypot(dx, dy)
        if seg < 0.0001 { return }
        if seg > 0.4 { st.dir = atan2(dy, dx) }

        while st.nextAt <= st.dist + seg {
            if st.dabs > 60000 { break }
            let t = (st.nextAt - st.dist) / seg
            let p = CGPoint(x: a.p.x + dx * t, y: a.p.y + dy * t)
            let pr = a.pr + (b.pr - a.pr) * t
            let d = diameter(s, spec, pr)
            placeDab(ctx, spec, center: p, diameter: d, flow: flowAmount(s, spec, pr), &st)
            st.dabs += 1
            st.nextAt += max(0.5, d * CGFloat(spec.spacing))
        }
        st.dist += seg
    }

    static func stampPath(_ path: [PathPoint], stroke s: Stroke, spec: BrushSpec, ctx: CGContext) {
        guard let first = path.first else { return }
        var st = makeState(for: s, spec: spec)
        firstDab(first, stroke: s, spec: spec, st: &st, ctx: ctx)
        if path.count > 1 {
            for i in 1..<path.count {
                stampSegment(from: path[i - 1], to: path[i], stroke: s, spec: spec, st: &st, ctx: ctx)
            }
        }
        ctx.setAlpha(1)
    }

    // MARK: - Path

    /// Smooths the raw input points (quadratic curves through midpoints).
    static func smoothedPath(_ s: Stroke) -> [PathPoint] {
        let pts = s.points
        guard !pts.isEmpty else { return [] }

        func pt(_ i: Int) -> CGPoint { CGPoint(x: CGFloat(pts[i].x), y: CGFloat(pts[i].y)) }
        func pr(_ i: Int) -> CGFloat { CGFloat(pts[i].pressure) }

        if pts.count == 1 { return [PathPoint(p: pt(0), pr: pr(0))] }
        if pts.count == 2 { return [PathPoint(p: pt(0), pr: pr(0)), PathPoint(p: pt(1), pr: pr(1))] }

        var out = [PathPoint(p: pt(0), pr: pr(0))]
        var prev = pt(0)
        var prevP = pr(0)

        for i in 1..<(pts.count - 1) {
            let c = pt(i)
            let n = pt(i + 1)
            let end = CGPoint(x: (c.x + n.x) / 2, y: (c.y + n.y) / 2)
            let endP = (pr(i) + pr(i + 1)) / 2
            let length = hypot(c.x - prev.x, c.y - prev.y) + hypot(end.x - c.x, end.y - c.y)
            let steps = max(2, min(14, Int(length / 2)))
            for k in 1...steps {
                let t = CGFloat(k) / CGFloat(steps)
                let mt = 1 - t
                let x = mt * mt * prev.x + 2 * mt * t * c.x + t * t * end.x
                let y = mt * mt * prev.y + 2 * mt * t * c.y + t * t * end.y
                out.append(PathPoint(p: CGPoint(x: x, y: y), pr: prevP + (endP - prevP) * t))
            }
            prev = end
            prevP = endP
        }

        out.append(PathPoint(p: pt(pts.count - 1), pr: pr(pts.count - 1)))
        return out
    }

    static func strokeBounds(_ path: [PathPoint], _ s: Stroke, _ spec: BrushSpec) -> CGRect {
        var r = CGRect.null
        for p in path {
            r = r.union(CGRect(x: p.p.x, y: p.p.y, width: 0, height: 0))
        }
        let maxD = CGFloat(s.size * spec.sizeScale) * (1 + CGFloat(spec.sizeJitter))
        let reach: CGFloat = spec.style == .splatter ? 1.8 : 0.75
        let pad = maxD * (reach + CGFloat(spec.scatter)) + 4
        return r.insetBy(dx: -pad, dy: -pad)
    }

    // MARK: - Drawing

    /// Composites a stroke bitmap using the stroke's opacity and blend mode.
    static func drawBitmap(_ img: CGImage, rect: CGRect, stroke s: Stroke, spec: BrushSpec, ctx: CGContext) {
        ctx.saveGState()
        ctx.setAlpha(CGFloat((s.isEraser ? 1 : s.opacity) * spec.strokeAlpha))
        ctx.setBlendMode(s.isEraser ? .destinationOut : (spec.multiply ? .multiply : .normal))
        ctx.translateBy(x: rect.minX, y: rect.maxY)
        ctx.scaleBy(x: 1, y: -1)
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: rect.width, height: rect.height))
        ctx.restoreGState()
    }

    static func drawStroke(_ s: Stroke, in ctx: CGContext, width: Int, height: Int, scale: CGFloat) {
        let spec = s.brush.spec
        let path = smoothedPath(s)
        guard !path.isEmpty else { return }

        let groupAlpha = (s.isEraser ? 1 : s.opacity) * spec.strokeAlpha
        if !s.isEraser && !spec.multiply && groupAlpha > 0.999 {
            // Opaque strokes can be stamped straight onto the layer.
            ctx.saveGState()
            stampPath(path, stroke: s, spec: spec, ctx: ctx)
            ctx.restoreGState()
            return
        }

        // Everything else is painted into its own small bitmap first, then composited once.
        let canvas = CGRect(x: 0, y: 0, width: CGFloat(width), height: CGFloat(height))
        let b = strokeBounds(path, s, spec).intersection(canvas)
        if b.isNull || b.isEmpty { return }

        let x0 = Int(floor(b.minX * scale))
        let y0 = Int(floor(b.minY * scale))
        let x1 = Int(ceil(b.maxX * scale))
        let y1 = Int(ceil(b.maxY * scale))
        let pw = x1 - x0
        let ph = y1 - y0
        guard pw > 0, ph > 0, pw * ph < 80_000_000 else { return }
        guard let bctx = makeBitmapContext(pw, ph) else { return }

        bctx.translateBy(x: 0, y: CGFloat(ph))
        bctx.scaleBy(x: scale, y: -scale)
        bctx.translateBy(x: -CGFloat(x0) / scale, y: -CGFloat(y0) / scale)
        stampPath(path, stroke: s, spec: spec, ctx: bctx)

        guard let img = bctx.makeImage() else { return }
        let rect = CGRect(x: CGFloat(x0) / scale, y: CGFloat(y0) / scale,
                          width: CGFloat(pw) / scale, height: CGFloat(ph) / scale)
        drawBitmap(img, rect: rect, stroke: s, spec: spec, ctx: ctx)
    }

    /// Draws the given layers of a frame (bottom layer first). Each layer is its own transparency
    /// group, so the eraser only affects the layer it is drawn on.
    static func drawFrame(_ frame: Frame, layers: [LayerInfo], in ctx: CGContext,
                          width: Int, height: Int, scale: CGFloat) {
        let bounds = CGRect(x: 0, y: 0, width: CGFloat(width), height: CGFloat(height))
        for layer in layers where layer.visible {
            let strokes = frame.strokes[layer.id] ?? []
            if strokes.isEmpty { continue }

            ctx.saveGState()
            ctx.setAlpha(CGFloat(layer.opacity))
            ctx.beginTransparencyLayer(in: bounds, auxiliaryInfo: nil)
            ctx.setAlpha(1)
            for s in strokes {
                drawStroke(s, in: ctx, width: width, height: height, scale: scale)
            }
            ctx.endTransparencyLayer()
            ctx.restoreGState()
        }
    }

    // MARK: - Bitmaps

    static func makeImage(frame: Frame,
                          layers: [LayerInfo],
                          width: Int,
                          height: Int,
                          scale: CGFloat,
                          background: RGBA?,
                          tint: RGBA?) -> CGImage? {
        let pw = max(1, Int(ceil(CGFloat(width) * scale)))
        let ph = max(1, Int(ceil(CGFloat(height) * scale)))
        guard let ctx = makeBitmapContext(pw, ph) else { return nil }

        // Flip so model space is top-left origin, y down.
        ctx.translateBy(x: 0, y: CGFloat(ph))
        ctx.scaleBy(x: scale, y: -scale)

        let full = CGRect(x: 0, y: 0, width: CGFloat(pw) / scale, height: CGFloat(ph) / scale)
        if let bg = background {
            ctx.setFillColor(bg.cgColor)
            ctx.fill(full)
        }
        drawFrame(frame, layers: layers, in: ctx, width: width, height: height, scale: scale)

        if let t = tint {
            ctx.setBlendMode(.sourceIn)
            ctx.setFillColor(t.cgColor)
            ctx.fill(full)
        }
        return ctx.makeImage()
    }

    static func layerSignature(_ layers: [LayerInfo]) -> String {
        layers.map { "\($0.id.uuidString.prefix(6)):\($0.visible ? 1 : 0):\(Int($0.opacity * 100))" }
            .joined(separator: ",")
    }

    static func cachedImage(frame: Frame,
                            layers: [LayerInfo],
                            width: Int,
                            height: Int,
                            scale: CGFloat,
                            background: RGBA?,
                            tint: RGBA?) -> CGImage? {
        let keyString = "\(frame.id.uuidString)|\(frame.rev)|\(layerSignature(layers))|\(width)x\(height)@\(Int(scale * 1000))|\(background?.key ?? "-")|\(tint?.key ?? "-")"
        let key = NSString(string: keyString)
        if let hit = cache.object(forKey: key) { return hit.image }
        guard let img = makeImage(frame: frame, layers: layers, width: width, height: height,
                                  scale: scale, background: background, tint: tint) else { return nil }
        cache.setObject(ImageBox(img), forKey: key, cost: img.width * img.height * 4)
        return img
    }

    static func thumbnail(frame: Frame, data: ProjectData, height: CGFloat) -> NSImage? {
        let scale = (height * 2) / CGFloat(max(1, data.height))
        guard let img = cachedImage(frame: frame, layers: frame.layers, width: data.width, height: data.height,
                                    scale: scale, background: data.background, tint: nil) else { return nil }
        return NSImage(cgImage: img, size: NSSize(width: CGFloat(img.width) / 2, height: CGFloat(img.height) / 2))
    }

    /// Reads the color of one canvas pixel (paper included).
    static func sampleColor(frame: Frame, data: ProjectData, x: Int, y: Int) -> RGBA? {
        guard let img = makeImage(frame: frame, layers: frame.layers, width: data.width, height: data.height,
                                  scale: 1, background: data.background, tint: nil) else { return nil }
        var px = [UInt8](repeating: 0, count: 4)
        let ok: Bool = px.withUnsafeMutableBytes { buf in
            guard let base = buf.baseAddress,
                  let c = CGContext(data: base, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                                    space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
            else { return false }
            c.draw(img, in: CGRect(x: -CGFloat(x), y: -CGFloat(img.height - 1 - y),
                                   width: CGFloat(img.width), height: CGFloat(img.height)))
            return true
        }
        guard ok else { return nil }
        let a = Double(px[3]) / 255
        if a <= 0 { return nil }
        return RGBA(r: Double(px[0]) / 255 / a, g: Double(px[1]) / 255 / a, b: Double(px[2]) / 255 / a, a: 1)
    }
}
