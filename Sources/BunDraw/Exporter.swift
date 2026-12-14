import Foundation
import AVFoundation
import CoreVideo
import CoreMedia
import ImageIO
import UniformTypeIdentifiers

enum ExportKind {
    case mp4
    case gif
    case png
}

struct ExportError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

enum Exporter {
    @discardableResult
    static func run(_ kind: ExportKind,
                    data: ProjectData,
                    to url: URL,
                    progress: @escaping (Double) -> Void) throws -> URL {
        switch kind {
        case .mp4:
            try exportMP4(data, to: url, progress: progress)
            return url
        case .gif:
            try exportGIF(data, to: url, progress: progress)
            return url
        case .png:
            return try exportPNG(data, into: url, progress: progress)
        }
    }

    private static func frameImage(_ frame: Frame, _ data: ProjectData, scale: CGFloat) -> CGImage? {
        Renderer.makeImage(frame: frame, layers: frame.layers, width: data.width, height: data.height,
                           scale: scale, background: data.background, tint: nil)
    }

    // MARK: - MP4

    private static func exportMP4(_ data: ProjectData, to url: URL, progress: @escaping (Double) -> Void) throws {
        try? FileManager.default.removeItem(at: url)

        let w = max(2, (data.width / 2) * 2)
        let h = max(2, (data.height / 2) * 2)
        let fps = max(1, data.fps)

        let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
        let settings: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: w,
            AVVideoHeightKey: h,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: max(2_000_000, w * h * 4),
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
            ] as [String: Any]
        ]
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        input.expectsMediaDataInRealTime = false
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(
            assetWriterInput: input,
            sourcePixelBufferAttributes: [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                kCVPixelBufferWidthKey as String: w,
                kCVPixelBufferHeightKey as String: h
            ])

        guard writer.canAdd(input) else { throw ExportError(message: "Couldn't set up the video writer.") }
        writer.add(input)
        guard writer.startWriting() else {
            throw ExportError(message: writer.error?.localizedDescription ?? "Couldn't start writing the video.")
        }
        writer.startSession(atSourceTime: .zero)

        for (i, frame) in data.frames.enumerated() {
            try autoreleasepool {
                while !input.isReadyForMoreMediaData {
                    if writer.status == .failed {
                        throw ExportError(message: writer.error?.localizedDescription ?? "Video writing failed.")
                    }
                    Thread.sleep(forTimeInterval: 0.005)
                }

                guard let img = frameImage(frame, data, scale: 1) else {
                    throw ExportError(message: "Couldn't render frame \(i + 1).")
                }

                var buffer: CVPixelBuffer?
                let attrs: [String: Any] = [
                    kCVPixelBufferCGImageCompatibilityKey as String: true,
                    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
                ]
                CVPixelBufferCreate(kCFAllocatorDefault, w, h, kCVPixelFormatType_32BGRA, attrs as CFDictionary, &buffer)
                guard let pb = buffer else { throw ExportError(message: "Out of memory while exporting.") }

                CVPixelBufferLockBaseAddress(pb, [])
                if let base = CVPixelBufferGetBaseAddress(pb),
                   let space = CGColorSpace(name: CGColorSpace.sRGB),
                   let ctx = CGContext(data: base,
                                       width: w,
                                       height: h,
                                       bitsPerComponent: 8,
                                       bytesPerRow: CVPixelBufferGetBytesPerRow(pb),
                                       space: space,
                                       bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) {
                    ctx.interpolationQuality = .high
                    ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
                }
                CVPixelBufferUnlockBaseAddress(pb, [])

                let time = CMTime(value: Int64(i), timescale: Int32(fps))
                if !adaptor.append(pb, withPresentationTime: time) {
                    throw ExportError(message: writer.error?.localizedDescription ?? "Couldn't write frame \(i + 1).")
                }
                progress(Double(i + 1) / Double(data.frames.count))
            }
        }

        input.markAsFinished()
        let done = DispatchSemaphore(value: 0)
        writer.finishWriting { done.signal() }
        done.wait()

        if writer.status != .completed {
            throw ExportError(message: writer.error?.localizedDescription ?? "The video didn't finish baking.")
        }
    }

    // MARK: - GIF

    private static func exportGIF(_ data: ProjectData, to url: URL, progress: @escaping (Double) -> Void) throws {
        try? FileManager.default.removeItem(at: url)
        guard let dest = CGImageDestinationCreateWithURL(url as CFURL,
                                                         UTType.gif.identifier as CFString,
                                                         data.frames.count,
                                                         nil) else {
            throw ExportError(message: "Couldn't create the GIF file.")
        }
        let fileProps = [kCGImagePropertyGIFDictionary as String: [kCGImagePropertyGIFLoopCount as String: 0]]
        CGImageDestinationSetProperties(dest, fileProps as CFDictionary)

        // Keep GIFs a sensible size.
        let scale = min(1, 800 / CGFloat(max(1, data.width)))
        let delay = 1.0 / Double(max(1, data.fps))
        let frameProps = [kCGImagePropertyGIFDictionary as String: [kCGImagePropertyGIFDelayTime as String: delay]]

        for (i, frame) in data.frames.enumerated() {
            try autoreleasepool {
                guard let img = frameImage(frame, data, scale: scale) else {
                    throw ExportError(message: "Couldn't render frame \(i + 1).")
                }
                CGImageDestinationAddImage(dest, img, frameProps as CFDictionary)
                progress(Double(i + 1) / Double(data.frames.count) * 0.95)
            }
        }
        guard CGImageDestinationFinalize(dest) else {
            throw ExportError(message: "Couldn't finish writing the GIF.")
        }
        progress(1)
    }

    // MARK: - PNG sequence

    private static func exportPNG(_ data: ProjectData, into dir: URL, progress: @escaping (Double) -> Void) throws -> URL {
        let folder = dir.appendingPathComponent("\(data.name) frames", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

        for (i, frame) in data.frames.enumerated() {
            try autoreleasepool {
                guard let img = frameImage(frame, data, scale: 1) else {
                    throw ExportError(message: "Couldn't render frame \(i + 1).")
                }
                let file = folder.appendingPathComponent(String(format: "frame_%04d.png", i + 1))
                guard let dest = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil) else {
                    throw ExportError(message: "Couldn't create \(file.lastPathComponent).")
                }
                CGImageDestinationAddImage(dest, img, nil)
                guard CGImageDestinationFinalize(dest) else {
                    throw ExportError(message: "Couldn't write \(file.lastPathComponent).")
                }
                progress(Double(i + 1) / Double(data.frames.count))
            }
        }
        return folder
    }
}
