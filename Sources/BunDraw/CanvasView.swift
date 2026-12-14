import SwiftUI
import AppKit

struct CanvasView: NSViewRepresentable {
    @ObservedObject var state: AppState

    func makeNSView(context: Context) -> CanvasNSView {
        let v = CanvasNSView()
        v.state = state
        DispatchQueue.main.async { v.window?.makeFirstResponder(v) }
        return v
    }

    func updateNSView(_ v: CanvasNSView, context: Context) {
        v.state = state
        v.needsDisplay = true
    }
}

/// The drawing surface. Handles mouse / trackpad / pen input (including pressure), zoom, pan and Krita-style shortcuts.
final class CanvasNSView: NSView {
    weak var state: AppState?

    private var live: Stroke?
    private var liveBuffer: LiveBuffer?
    private var liveLayer: UUID?
    private var smoothPressure: Float = 1
    private var hover: CGPoint?
    private var zoom: CGFloat = 1
    private var pan: CGPoint = .zero
    private var typed = ""

    private var spaceDown = false
    private var spaceUsedForPan = false
    private var panning = false
    private var lastDragPoint: CGPoint = .zero

    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func resignFirstResponder() -> Bool {
        spaceDown = false
        return super.resignFirstResponder()
    }

    private let emptyLines = [
        "Draw something, baker!",
        "Knead some inspiration…",
        "A blank slate. Like fresh dough.",
        "Proof your ideas here.",
        "Sketch first, butter later."
    ]

    // MARK: - Geometry

    private func fitBase() -> CGFloat {
        guard let d = state?.data else { return 1 }
        let avail = bounds.insetBy(dx: 28, dy: 28)
        guard avail.width > 10, avail.height > 10, d.width > 0, d.height > 0 else { return 1 }
        let base = min(avail.width / CGFloat(d.width), avail.height / CGFloat(d.height))
        return (base.isFinite && base > 0) ? base : 1
    }

    private func fittedRect() -> CGRect {
        guard let d = state?.data else { return .zero }
        let s = fitBase() * zoom
        let w = CGFloat(d.width) * s
        let h = CGFloat(d.height) * s
        return CGRect(x: bounds.midX - w / 2 + pan.x, y: bounds.midY - h / 2 + pan.y, width: w, height: h)
    }

    private func scale(for rect: CGRect) -> CGFloat {
        guard let d = state?.data, d.width > 0 else { return 1 }
        return rect.width / CGFloat(d.width)
    }

    private func modelPoint(_ e: NSEvent) -> CGPoint {
        let v = convert(e.locationInWindow, from: nil)
        let r = fittedRect()
        let s = max(0.0001, scale(for: r))
        return CGPoint(x: (v.x - r.minX) / s, y: (v.y - r.minY) / s)
    }

    private func viewPoint(fromModel p: CGPoint) -> CGPoint {
        let r = fittedRect()
        let s = scale(for: r)
        return CGPoint(x: r.minX + p.x * s, y: r.minY + p.y * s)
    }

    private func clampedPressure(_ e: NSEvent) -> Float {
        max(0, min(1, e.pressure))
    }

    private func invalidate(_ points: [CGPoint], padding: CGFloat) {
        guard !points.isEmpty else { return }
        var rect = CGRect.null
        for p in points {
            rect = rect.union(CGRect(x: p.x - padding, y: p.y - padding, width: padding * 2, height: padding * 2))
        }
        setNeedsDisplay(rect)
    }

    private func zoomBy(_ f: CGFloat) {
        zoom = max(0.1, min(20, zoom * f))
        needsDisplay = true
    }

    private func strokePadding(_ s: Stroke) -> CGFloat {
        let spec = s.brush.spec
        let reach: CGFloat = spec.style == .splatter ? 2.6 : 1.2
        return CGFloat(s.size * spec.sizeScale) * scale(for: fittedRect()) * reach + 14
    }

    // MARK: - Tracking / cursor

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        for t in trackingAreas { removeTrackingArea(t) }
        addTrackingArea(NSTrackingArea(rect: .zero,
                                       options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                                       owner: self,
                                       userInfo: nil))
    }

    override func resetCursorRects() {
        addCursorRect(bounds, cursor: .crosshair)
    }

    private func ringPadding() -> CGFloat {
        guard let s = state else { return 20 }
        let size = s.activeSize * s.activeKind.spec.sizeScale
        return CGFloat(size) * scale(for: fittedRect()) / 2 + 6
    }

    override func mouseMoved(with event: NSEvent) {
        let old = hover
        let new = convert(event.locationInWindow, from: nil)
        hover = new
        invalidate([old, new].compactMap { $0 }, padding: ringPadding() + 2)
    }

    override func mouseExited(with event: NSEvent) {
        if let old = hover {
            hover = nil
            invalidate([old], padding: ringPadding() + 2)
        }
    }

    // MARK: - Mouse / pen input

    override func mouseDown(with event: NSEvent) {
        window?.makeFirstResponder(self)
        guard let state = state, !state.isPlaying else { return }
        let viewPt = convert(event.locationInWindow, from: nil)

        // Space + drag = pan (like Krita)
        if spaceDown {
            panning = true
            spaceUsedForPan = true
            lastDragPoint = viewPt
            NSCursor.closedHand.set()
            return
        }

        // Color picker tool, or Cmd + click
        if state.tool == .picker || event.modifierFlags.contains(.command) {
            let m = modelPoint(event)
            state.pickColor(x: m.x, y: m.y)
            return
        }

        guard let layer = state.frameLayers.first(where: { $0.id == state.currentLayerID }) else { return }
        if layer.locked {
            state.status = "That layer is locked. 🔒"
            return
        }
        if !layer.visible {
            state.status = "That layer is hidden. Show it to draw on it."
            return
        }

        let p = modelPoint(event)
        smoothPressure = clampedPressure(event)
        let kind = state.activeKind
        let spec = kind.spec
        let stroke = Stroke(points: [StrokePoint(x: Float(p.x), y: Float(p.y), pressure: smoothPressure)],
                            color: state.color,
                            size: state.activeSize,
                            opacity: spec.isEraser ? 1 : state.opacity,
                            brush: kind,
                            sensitivity: state.pressureSensitivity)
        live = stroke
        liveLayer = layer.id
        let d = state.data
        liveBuffer = LiveBuffer(stroke: stroke, spec: spec, width: d.width, height: d.height,
                                scale: Renderer.editScale(width: d.width, height: d.height))
        liveBuffer?.add(PathPoint(p: p, pr: CGFloat(smoothPressure)), stroke: stroke, spec: spec)
        invalidate([viewPoint(fromModel: p)], padding: strokePadding(stroke))
    }

    override func mouseDragged(with event: NSEvent) {
        if panning {
            let now = convert(event.locationInWindow, from: nil)
            pan.x += now.x - lastDragPoint.x
            pan.y += now.y - lastDragPoint.y
            lastDragPoint = now
            needsDisplay = true
            return
        }

        guard live != nil else { return }
        let p = modelPoint(event)
        let raw = clampedPressure(event)
        smoothPressure = smoothPressure * 0.55 + raw * 0.45

        if let last = live?.points.last {
            let d = hypot(CGFloat(last.x) - p.x, CGFloat(last.y) - p.y)
            if d < 0.5 && abs(last.pressure - smoothPressure) < 0.03 { return }
        }

        let prevModel: CGPoint? = live?.points.last.map { CGPoint(x: CGFloat($0.x), y: CGFloat($0.y)) }
        live?.points.append(StrokePoint(x: Float(p.x), y: Float(p.y), pressure: smoothPressure))
        hover = convert(event.locationInWindow, from: nil)

        if let s = live, let buffer = liveBuffer {
            buffer.add(PathPoint(p: p, pr: CGFloat(smoothPressure)), stroke: s, spec: s.brush.spec)
            var pts = [viewPoint(fromModel: p)]
            if let pm = prevModel { pts.append(viewPoint(fromModel: pm)) }
            invalidate(pts, padding: strokePadding(s))
        }
    }

    override func mouseUp(with event: NSEvent) {
        if panning {
            panning = false
            window?.invalidateCursorRects(for: self)
            return
        }
        guard let stroke = live, let state = state else { return }
        live = nil
        liveBuffer = nil
        liveLayer = nil
        state.commit(stroke)
        needsDisplay = true
    }

    // MARK: - Zoom / pan

    override func magnify(with event: NSEvent) {
        zoomBy(1 + event.magnification)
    }

    override func scrollWheel(with event: NSEvent) {
        var dx = event.scrollingDeltaX
        var dy = event.scrollingDeltaY
        if !event.hasPreciseScrollingDeltas {
            dx *= 8
            dy *= 8
        }
        if event.modifierFlags.contains(.command) {
            zoomBy(1 + dy * 0.01)
        } else {
            pan.x += dx
            pan.y += dy
            needsDisplay = true
        }
    }

    // MARK: - Keyboard (Krita defaults)

    override func keyUp(with event: NSEvent) {
        guard let state = state else { return }
        if event.charactersIgnoringModifiers == " " {
            spaceDown = false
            // A tap on Space (no drag) plays / pauses the animation.
            if !spaceUsedForPan { state.togglePlay() }
        }
    }

    override func keyDown(with event: NSEvent) {
        guard let state = state else { return }
        let cmd = event.modifierFlags.contains(.command)
        let shift = event.modifierFlags.contains(.shift)

        // Special keys
        switch event.keyCode {
        case 123: state.gotoFrame(state.currentFrame - 1); return          // ← previous frame
        case 124: state.gotoFrame(state.currentFrame + 1); return          // → next frame
        case 116:                                                          // Page Up
            if cmd { state.moveLayer(up: true) } else { state.selectNeighborLayer(up: true) }
            return
        case 121:                                                          // Page Down
            if cmd { state.moveLayer(up: false) } else { state.selectNeighborLayer(up: false) }
            return
        case 114: state.addLayer(); return                                 // Insert: new layer
        case 51, 117:                                                      // Delete
            if shift { state.deleteLayer() } else { state.clearLayer() }
            return
        case 96: state.export(.mp4); return                                // F5: export
        default: break
        }

        let chars = event.charactersIgnoringModifiers?.lowercased() ?? ""

        if cmd {
            switch chars {
            case "=", "+": zoomBy(1.25)
            case "-": zoomBy(0.8)
            case "j": state.duplicateLayer()
            case "n": if shift { state.addLayer() }
            default: break
            }
            return
        }

        if chars == " " {
            if !event.isARepeat {
                spaceDown = true
                spaceUsedForPan = false
            }
            return
        }

        switch chars {
        case "b": state.tool = .brush
        case "e": state.toggleEraser()
        case "p": state.togglePicker()
        case "x": state.swapColors()
        case "d": state.resetColors()
        case "[": state.adjustSize(up: false)
        case "]": state.adjustSize(up: true)
        case "i": state.adjustOpacity(up: false)
        case "o": state.adjustOpacity(up: true)
        case ",": state.gotoFrame(state.currentFrame - 1)
        case ".": state.gotoFrame(state.currentFrame + 1)
        case "n": state.onionEnabled.toggle()
        case "1":
            // 100%: one canvas pixel per screen pixel
            let backing = window?.backingScaleFactor ?? 2
            zoom = (1 / backing) / fitBase()
            pan = .zero
            needsDisplay = true
        case "2", "0":
            // Fit to screen
            zoom = 1
            pan = .zero
            needsDisplay = true
        default: break
        }

        // Secret words. Shhh.
        if let c = chars.first, c.isLetter {
            typed.append(c)
            if typed.count > 12 { typed.removeFirst() }
            if typed.hasSuffix("butter") {
                state.color = .hex(0xFFC857)
                state.tool = .brush
                state.status = "Butter up! 🧈 Golden butter ink selected."
                typed = ""
            } else if typed.hasSuffix("bun") {
                state.bakeBuns(secret: false)
                typed = ""
            }
        }
    }

    // MARK: - Drawing

    private func drawImage(_ img: CGImage, in ctx: CGContext, w: CGFloat, h: CGFloat, alpha: CGFloat) {
        ctx.saveGState()
        ctx.setAlpha(alpha)
        ctx.interpolationQuality = .high
        ctx.translateBy(x: 0, y: h)
        ctx.scaleBy(x: 1, y: -1)
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        ctx.restoreGState()
    }

    private func drawLiveComposite(frame: Frame, layerID: UUID, buffer: LiveBuffer, stroke: Stroke,
                                   in ctx: CGContext, data: ProjectData, es: CGFloat) {
        let layers = frame.layers
        guard let li = layers.firstIndex(where: { $0.id == layerID }) else { return }
        let w = CGFloat(data.width)
        let h = CGFloat(data.height)
        let bounds = CGRect(x: 0, y: 0, width: w, height: h)

        // Layers underneath
        if li > 0 {
            let below = Array(layers[0..<li])
            if let img = Renderer.cachedImage(frame: frame, layers: below, width: data.width, height: data.height,
                                              scale: es, background: nil, tint: nil) {
                drawImage(img, in: ctx, w: w, h: h, alpha: 1)
            }
        }

        // The layer being drawn on: its finished strokes plus the live stroke, as one group.
        let layer = layers[li]
        if layer.visible {
            var solo = layer
            solo.opacity = 1
            ctx.saveGState()
            ctx.setAlpha(CGFloat(layer.opacity))
            ctx.beginTransparencyLayer(in: bounds, auxiliaryInfo: nil)
            ctx.setAlpha(1)
            if !(frame.strokes[layer.id] ?? []).isEmpty,
               let img = Renderer.cachedImage(frame: frame, layers: [solo], width: data.width, height: data.height,
                                              scale: es, background: nil, tint: nil) {
                drawImage(img, in: ctx, w: w, h: h, alpha: 1)
            }
            if let liveImg = buffer.image() {
                ctx.interpolationQuality = .high
                Renderer.drawBitmap(liveImg, rect: buffer.rect, stroke: stroke, spec: stroke.brush.spec, ctx: ctx)
            }
            ctx.endTransparencyLayer()
            ctx.restoreGState()
        }

        // Layers on top
        if li + 1 < layers.count {
            let above = Array(layers[(li + 1)...])
            if let img = Renderer.cachedImage(frame: frame, layers: above, width: data.width, height: data.height,
                                              scale: es, background: nil, tint: nil) {
                drawImage(img, in: ctx, w: w, h: h, alpha: 1)
            }
        }
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let state = state, let ctx = NSGraphicsContext.current?.cgContext else { return }
        let data = state.data

        Theme.workspace.setFill()
        bounds.fill()

        guard state.currentFrame < data.frames.count else { return }
        let rect = fittedRect()
        guard rect.width > 1, rect.height > 1 else { return }
        let s = scale(for: rect)
        let w = CGFloat(data.width)
        let h = CGFloat(data.height)
        let frame = data.frames[state.currentFrame]
        let es = Renderer.editScale(width: data.width, height: data.height)

        // Paper + shadow
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -4), blur: 18,
                      color: NSColor.black.withAlphaComponent(0.5).cgColor)
        ctx.setFillColor(data.background.cgColor)
        ctx.fill(rect)
        ctx.restoreGState()

        // Everything inside the paper
        ctx.saveGState()
        ctx.clip(to: rect)
        ctx.translateBy(x: rect.minX, y: rect.minY)
        ctx.scaleBy(x: s, y: s)
        ctx.interpolationQuality = .high

        if state.onionEnabled && !state.isPlaying {
            let cur = state.currentFrame
            for k in stride(from: state.onionCount, through: 1, by: -1) {
                let alpha = CGFloat(0.4 / Double(k))
                if cur - k >= 0 {
                    let f = data.frames[cur - k]
                    if let img = Renderer.cachedImage(frame: f, layers: f.layers,
                                                      width: data.width, height: data.height, scale: 1,
                                                      background: nil, tint: Theme.onionPrev) {
                        drawImage(img, in: ctx, w: w, h: h, alpha: alpha)
                    }
                }
                if cur + k < data.frames.count {
                    let f = data.frames[cur + k]
                    if let img = Renderer.cachedImage(frame: f, layers: f.layers,
                                                      width: data.width, height: data.height, scale: 1,
                                                      background: nil, tint: Theme.onionNext) {
                        drawImage(img, in: ctx, w: w, h: h, alpha: alpha)
                    }
                }
            }
        }

        if state.isPlaying {
            if let img = Renderer.cachedImage(frame: frame, layers: frame.layers,
                                              width: data.width, height: data.height, scale: 1,
                                              background: nil, tint: nil) {
                drawImage(img, in: ctx, w: w, h: h, alpha: 1)
            }
        } else if let st = live, let buffer = liveBuffer, let lid = liveLayer {
            drawLiveComposite(frame: frame, layerID: lid, buffer: buffer, stroke: st,
                              in: ctx, data: data, es: es)
        } else if let img = Renderer.cachedImage(frame: frame, layers: frame.layers,
                                                 width: data.width, height: data.height, scale: es,
                                                 background: nil, tint: nil) {
            drawImage(img, in: ctx, w: w, h: h, alpha: 1)
        }
        ctx.restoreGState()

        // Empty-canvas watermark
        if frame.isEmpty && live == nil && !state.isPlaying {
            let line = emptyLines[state.currentFrame % emptyLines.count]
            let bun = NSAttributedString(string: "🍞", attributes: [.font: NSFont.systemFont(ofSize: 72)])
            let text = NSAttributedString(string: line, attributes: [
                .font: NSFont.systemFont(ofSize: 16, weight: .semibold),
                .foregroundColor: NSColor(srgbRed: 0.45, green: 0.3, blue: 0.16, alpha: 0.45)
            ])
            let bs = bun.size()
            let ts = text.size()
            bun.draw(at: NSPoint(x: rect.midX - bs.width / 2, y: rect.midY - bs.height / 2 - 18))
            text.draw(at: NSPoint(x: rect.midX - ts.width / 2, y: rect.midY + bs.height / 2 - 8))
        }

        // Brush ring
        if let hp = hover, !state.isPlaying, !spaceDown {
            let size = CGFloat(state.activeSize * state.activeKind.spec.sizeScale) * s
            let diameter = max(4, size)
            let r = CGRect(x: hp.x - diameter / 2, y: hp.y - diameter / 2, width: diameter, height: diameter)
            ctx.setLineWidth(1)
            ctx.setStrokeColor(NSColor.white.withAlphaComponent(0.85).cgColor)
            ctx.strokeEllipse(in: r)
            ctx.setStrokeColor(NSColor.black.withAlphaComponent(0.55).cgColor)
            ctx.strokeEllipse(in: r.insetBy(dx: 1, dy: 1))
        }
    }
}
