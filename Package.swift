// swift-tools-version:5.8
import PackageDescription

let package = Package(
    name: "BunDraw",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(name: "BunDraw", path: "Sources/BunDraw")
    ]
)
