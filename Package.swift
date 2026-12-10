// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "CapgoCapacitorBlueDriver",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "CapgoCapacitorBlueDriver",
            targets: ["BlueDriverPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")
    ],
    targets: [
        .target(
            name: "BlueDriverPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor")
            ],
            path: "ios/Sources/BlueDriverPlugin"),
        .testTarget(
            name: "BlueDriverPluginTests",
            dependencies: ["BlueDriverPlugin"],
            path: "ios/Tests/BlueDriverPluginTests")
    ]
)
