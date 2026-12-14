import SwiftUI
import AppKit

/// Top half of a bun: a flat base with a round dome (used only if the embedded logo can't be decoded).
struct DomeShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addCurve(to: CGPoint(x: rect.maxX, y: rect.maxY),
                   control1: CGPoint(x: rect.minX, y: rect.minY - rect.height * 0.33),
                   control2: CGPoint(x: rect.maxX, y: rect.minY - rect.height * 0.33))
        p.closeSubpath()
        return p
    }
}

/// The Bun Draw logo: the bun-with-a-pencil artwork.
struct BunLogo: View {
    var size: CGFloat = 36

    private static let seedData: [(x: CGFloat, y: CGFloat, angle: Double)] = [
        (-0.24, -0.04, 25), (-0.12, -0.17, -15), (0.0, -0.27, 10),
        (0.12, -0.17, 20), (0.24, -0.04, -25), (0.0, -0.08, -5)
    ]

    var body: some View {
        if let img = LogoAssets.logo {
            Image(nsImage: img)
                .resizable()
                .interpolation(.high)
                .scaledToFit()
                .frame(width: size, height: size)
        } else {
            vectorLogo
        }
    }

    private var vectorLogo: some View {
        let seeds = BunLogo.seedData
        return ZStack {
            RoundedRectangle(cornerRadius: size * 0.12)
                .fill(LinearGradient(colors: [Color(hex: 0xC98B4E), Color(hex: 0x8B5A2B)],
                                     startPoint: .top, endPoint: .bottom))
                .frame(width: size * 0.92, height: size * 0.24)
                .offset(y: size * 0.30)

            Capsule()
                .fill(Theme.gold)
                .frame(width: size * 0.84, height: size * 0.10)
                .offset(y: size * 0.16)

            DomeShape()
                .fill(LinearGradient(colors: [Color(hex: 0xE8B070), Color(hex: 0xA8683A)],
                                     startPoint: .top, endPoint: .bottom))
                .frame(width: size * 0.92, height: size * 0.50)
                .offset(y: -size * 0.12)

            ForEach(0..<seeds.count, id: \.self) { i in
                Capsule()
                    .fill(Color(hex: 0xFFF1D0))
                    .frame(width: size * 0.10, height: size * 0.05)
                    .rotationEffect(.degrees(seeds[i].angle))
                    .offset(x: size * seeds[i].x, y: size * seeds[i].y)
            }
        }
        .frame(width: size, height: size)
    }
}

/// Easter egg: it's raining buns.
struct BunRain: View {
    private static let emojiList = ["🍞", "🥯", "🥐", "🥖"]

    var body: some View {
        let emojis = BunRain.emojiList
        return TimelineView(.animation) { timeline in
            GeometryReader { geo in
                let t = timeline.date.timeIntervalSinceReferenceDate
                ZStack {
                    ForEach(0..<30, id: \.self) { i in
                        let speed = 0.10 + Double(i % 5) * 0.035
                        let frac = (t * speed + Double(i) * 0.137).truncatingRemainder(dividingBy: 1)
                        let x = CGFloat((i * 53) % 97) / 97 * geo.size.width
                        let y = CGFloat(frac) * (geo.size.height + 120) - 60
                        Text(emojis[i % emojis.count])
                            .font(.system(size: 22 + CGFloat((i * 7) % 24)))
                            .rotationEffect(.degrees(t * 40 + Double(i) * 23))
                            .position(x: x, y: y)
                    }
                }
            }
        }
        .allowsHitTesting(false)
        .transition(.opacity)
    }
}
