import Foundation
import HealthKit

/// Lee la cantidad de pasos por día desde Apple Salud. No pide permiso de escritura ni guarda nada.
final class ProveedorHealthKit: ActivityProvider {
    let origen = "apple-salud"
    private let salud = HKHealthStore()
    private let tipoPasos = HKQuantityType(.stepCount)

    func estado() async throws -> EstadoActividad {
        guard HKHealthStore.isHealthDataAvailable() else { return .noDisponible }
        // Solo dice si falta mostrar el permiso. No revela qué se eligió.
        return try await withCheckedThrowingContinuation { continuacion in
            salud.getRequestStatusForAuthorization(toShare: [], read: [tipoPasos]) { peticion, error in
                if error != nil {
                    continuacion.resume(throwing: ErrorActividad.consulta)
                } else {
                    continuacion.resume(returning: peticion == .unnecessary ? .solicitado : .porConectar)
                }
            }
        }
    }

    func conectar() async throws {
        guard HKHealthStore.isHealthDataAvailable() else { throw ErrorActividad.noDisponible }
        try await salud.requestAuthorization(toShare: [], read: [tipoPasos])
    }

    func pasosDiarios(_ ventana: VentanaDias) async throws -> [PasosDia] {
        guard HKHealthStore.isHealthDataAvailable() else { throw ErrorActividad.noDisponible }
        return try await withCheckedThrowingContinuation { continuacion in
            // HealthKit combina las fuentes (iPhone y Watch); nunca se suman a mano.
            // Comprobar en el iPhone que coincide con la app Salud (docs/ios/estado.md).
            let consulta = HKStatisticsCollectionQuery(
                quantityType: tipoPasos,
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: ventana.inicio, end: ventana.ahora, options: []),
                options: .cumulativeSum,
                anchorDate: ventana.ancla,
                intervalComponents: DateComponents(calendar: ventana.calendario, timeZone: ventana.calendario.timeZone, day: 1)
            )
            consulta.initialResultsHandler = { _, resultado, error in
                guard let resultado else {
                    let bloqueado = (error as? HKError)?.code == .errorDatabaseInaccessible
                    continuacion.resume(throwing: bloqueado ? ErrorActividad.bloqueado : ErrorActividad.consulta)
                    return
                }
                var sumas: [String: Double] = [:]
                resultado.enumerateStatistics(from: ventana.inicio, to: ventana.ahora) { estadistica, _ in
                    if let suma = estadistica.sumQuantity() {
                        sumas[ventana.fecha(de: estadistica.startDate)] = suma.doubleValue(for: .count())
                    }
                }
                continuacion.resume(returning: ventana.componer(sumas))
            }
            salud.execute(consulta)
        }
    }
}
