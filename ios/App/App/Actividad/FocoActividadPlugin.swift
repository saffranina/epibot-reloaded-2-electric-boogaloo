import Capacitor
import Foundation

/// Puente mínimo entre la pantalla de Foco y el iPhone: pasos de Apple Salud, respaldos
/// y la IA del dispositivo para «Mi día». Nada de esto guarda datos.
/// Solo atiende a la página que viene dentro de la app; una página remota recibe un error.
@objc(FocoActividadPlugin)
final class FocoActividadPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FocoActividadPlugin"
    let jsName = "FocoActividad"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "conectar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pasosDiarios", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "respaldo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "estadoIA", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clasificar", returnType: CAPPluginReturnPromise)
    ]

    private let proveedor: ActivityProvider = {
        #if DEBUG
        // En Xcode: Product → Scheme → Edit Scheme → Run → Arguments → -FocoSimulado
        if ProcessInfo.processInfo.arguments.contains("-FocoSimulado") { return ProveedorSimulado() }
        #endif
        return ProveedorHealthKit()
    }()

    @objc func estado(_ call: CAPPluginCall) {
        atender(call) { proveedor in ["estado": try await proveedor.estado().rawValue] }
    }

    @objc func conectar(_ call: CAPPluginCall) {
        atender(call) { proveedor in
            try await proveedor.conectar()
            return [:]
        }
    }

    @objc func estadoIA(_ call: CAPPluginCall) {
        atender(call) { _ in ["estado": InterpreteRelato.estado()] }
    }

    /// Una frase de «Mi día» que las reglas no entendieron. El texto no sale del iPhone.
    @objc func clasificar(_ call: CAPPluginCall) {
        let frase = String((call.getString("frase") ?? "").prefix(300))
        atender(call) { _ in
            let m = try await InterpreteRelato.clasificar(frase)
            return ["medida": m.medida, "zona": m.zona, "nivel": m.nivel]
        }
    }

    /// El respaldo más nuevo que haya en la carpeta de Foco (Archivos → En mi iPhone → Foco), o vacío.
    @objc func respaldo(_ call: CAPPluginCall) {
        atender(call) { _ in
            let claves: Set<URLResourceKey> = [.contentModificationDateKey, .fileSizeKey]
            guard let carpeta = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
                  let archivos = try? FileManager.default.contentsOfDirectory(at: carpeta, includingPropertiesForKeys: Array(claves)) else { return [:] }
            let fecha = { (u: URL) in (try? u.resourceValues(forKeys: claves).contentModificationDate) ?? .distantPast }
            let candidatos = archivos.filter { url in
                url.lastPathComponent.hasPrefix("foco-respaldo-") && url.pathExtension.lowercased() == "json"
                    && ((try? url.resourceValues(forKeys: claves).fileSize) ?? .max) < 50_000_000
            }
            guard let elegido = candidatos.max(by: { fecha($0) < fecha($1) }),
                  let texto = try? String(contentsOf: elegido, encoding: .utf8) else { return [:] }
            return ["nombre": elegido.lastPathComponent, "texto": texto]
        }
    }

    @objc func pasosDiarios(_ call: CAPPluginCall) {
        let ventana = VentanaDias(dias: call.getInt("dias") ?? 7)
        atender(call) { proveedor in
            guard let ventana else { throw ErrorActividad.consulta }
            let dias = try await proveedor.pasosDiarios(ventana)
            return [
                "origen": proveedor.origen,
                "zona": ventana.calendario.timeZone.identifier,
                "leido": ISO8601DateFormatter().string(from: ventana.ahora),
                "dias": dias.map { dia -> [String: Any] in
                    ["fecha": dia.fecha, "pasos": dia.pasos.map { $0 as Any } ?? NSNull(), "parcial": dia.parcial]
                }
            ]
        }
    }

    private func atender(_ call: CAPPluginCall, _ tarea: @escaping (ActivityProvider) async throws -> [String: Any]) {
        Task { @MainActor in
            guard let url = self.bridge?.webView?.url, url.scheme == "capacitor", url.host == "localhost" else {
                call.reject("Página no permitida", "NO_PERMITIDO")
                return
            }
            do {
                call.resolve(try await tarea(self.proveedor))
            } catch ErrorActividad.bloqueado {
                call.reject("El iPhone está bloqueado", "BLOQUEADO")
            } catch ErrorActividad.noDisponible {
                call.reject("Apple Salud no está disponible", "NO_DISPONIBLE")
            } catch {
                // Sin detalles: el mensaje podría terminar en un registro.
                call.reject("No se pudo leer Apple Salud", "CONSULTA")
            }
        }
    }
}
