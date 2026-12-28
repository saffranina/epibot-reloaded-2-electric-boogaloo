// swift-tools-version: 5.9
// Solo para probar las reglas de los días sin iPhone: `cd ios && swift test`. La app se abre con App/App.xcodeproj.
import PackageDescription

let package = Package(
    name: "FocoNucleo",
    platforms: [.iOS("16.4"), .macOS(.v13)],
    targets: [
        .target(name: "Nucleo", path: "App/App/Actividad/Nucleo"),
        .testTarget(name: "NucleoTests", dependencies: ["Nucleo"], path: "Pruebas/NucleoTests")
    ]
)
