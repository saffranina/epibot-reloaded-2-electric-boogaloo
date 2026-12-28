import Foundation

// Reglas de los pasos por día. No depende de HealthKit, así que se prueba sin iPhone (ver ios/Package.swift).

struct PasosDia: Equatable {
    let fecha: String   // AAAA-MM-DD en el calendario local
    let pasos: Int?     // nil = Salud no entregó muestras; nunca se convierte en cero
    let parcial: Bool   // true para hoy
}

enum EstadoActividad: String {
    case noDisponible = "no-disponible"
    case porConectar = "por-conectar"
    /// Ya se mostró el permiso. Apple no informa si la lectura fue concedida o negada.
    case solicitado
}

enum ErrorActividad: Error {
    case noDisponible
    case bloqueado   // iPhone bloqueado: Salud está cifrada
    case consulta
}

/// De dónde salen los pasos. Solo lectura.
protocol ActivityProvider {
    var origen: String { get }
    func estado() async throws -> EstadoActividad
    func conectar() async throws
    func pasosDiarios(_ ventana: VentanaDias) async throws -> [PasosDia]
}

/// Los últimos N días del calendario local, terminando hoy.
struct VentanaDias {
    static let maximo = 366

    let calendario: Calendar
    let ahora: Date
    let fechas: [String]
    let inicio: Date
    /// Medianoche desde la que HealthKit cuenta los intervalos de un día.
    let ancla: Date

    init?(dias: Int, ahora: Date = Date(), zona: TimeZone = .current) {
        guard (1...Self.maximo).contains(dias) else { return nil }
        var calendario = Calendar(identifier: .gregorian)
        calendario.timeZone = zona
        let hoy = calendario.startOfDay(for: ahora)
        // Se parte del mediodía: en algunas zonas la medianoche no existe el día del cambio de horario.
        let mediodia = calendario.date(byAdding: .hour, value: 12, to: hoy)!
        let inicios = (0..<dias).reversed().map { atras in
            calendario.startOfDay(for: calendario.date(byAdding: .day, value: -atras, to: mediodia)!)
        }
        // Si el primer día empieza a la 1:00 por el cambio de horario, el ancla retrocede hasta
        // una medianoche real; si no, todos los días siguientes se cortarían a la 1:00.
        var ancla = inicios[0]
        while calendario.component(.hour, from: ancla) != 0 {
            ancla = calendario.startOfDay(for: ancla.addingTimeInterval(-12 * 3600))
        }
        self.calendario = calendario
        self.ahora = ahora
        self.fechas = inicios.map { Self.clave($0, calendario) }
        self.inicio = inicios[0]
        self.ancla = ancla
    }

    func fecha(de instante: Date) -> String { Self.clave(instante, calendario) }

    /// Une las sumas diarias con todas las fechas pedidas. Lo que falta queda en nil.
    func componer(_ sumas: [String: Double]) -> [PasosDia] {
        fechas.map { PasosDia(fecha: $0, pasos: sumas[$0].map { Int($0.rounded()) }, parcial: $0 == fechas.last) }
    }

    private static func clave(_ instante: Date, _ calendario: Calendar) -> String {
        let c = calendario.dateComponents([.year, .month, .day], from: instante)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
}

/// Datos inventados para probar la pantalla en el simulador, que no trae pasos.
final class ProveedorSimulado: ActivityProvider {
    let origen = "simulado"
    private var conectado = false

    func estado() async throws -> EstadoActividad { conectado ? .solicitado : .porConectar }
    func conectar() async throws { conectado = true }
    func pasosDiarios(_ ventana: VentanaDias) async throws -> [PasosDia] {
        let serie: [Double?] = [6200, 2800, 4100, nil, 3500, 0, 5200]
        var sumas: [String: Double] = [:]
        for (i, fecha) in ventana.fechas.reversed().enumerated() {
            sumas[fecha] = serie[serie.count - 1 - i % serie.count]
        }
        return ventana.componer(sumas)
    }
}
