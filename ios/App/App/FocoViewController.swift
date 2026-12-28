import Capacitor
import Foundation
import UIKit

/// Pantalla web de Foco con el puente de Apple Salud.
class FocoViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FocoActividadPlugin())
        Self.excluirDeICloud()
        // El mismo fondo que la pantalla, claro u oscuro, para que no destelle al abrir.
        view.backgroundColor = .systemGroupedBackground
        webView?.isOpaque = false
        webView?.backgroundColor = .systemGroupedBackground
        webView?.scrollView.backgroundColor = .systemGroupedBackground
    }

    /// Los registros viven en Library/WebKit. Se excluyen de la copia de iCloud: son datos de salud.
    /// Por eso el respaldo se hace a mano desde Ajustes → Integraciones.
    private static func excluirDeICloud() {
        guard let biblioteca = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
        var carpeta = biblioteca.appendingPathComponent("WebKit", isDirectory: true)
        try? FileManager.default.createDirectory(at: carpeta, withIntermediateDirectories: true)
        var valores = URLResourceValues()
        valores.isExcludedFromBackup = true
        try? carpeta.setResourceValues(valores)
    }
}
