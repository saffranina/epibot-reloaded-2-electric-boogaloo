import Foundation
import HealthKit

/// PLAN 2: preparado, todavía sin conectar a nada y sin probar en un iPhone.
/// Avisa qué cambió en Salud desde la última vez (muestras nuevas y borradas) usando un ancla.
/// Los totales por día se siguen calculando con HKStatisticsCollectionQuery: sumar estas muestras
/// a mano contaría dos veces los pasos del iPhone y del Watch.
final class LectorIncremental {
    struct Cambios {
        let muestras: [HKSample]
        let borradas: [UUID]
        let ancla: HKQueryAnchor?
    }

    private let salud: HKHealthStore
    init(salud: HKHealthStore) { self.salud = salud }

    /// Guarda `ancla` recién después de haber aplicado los cambios. Si algo falla antes, se repite la lectura.
    func cambios(de tipo: HKSampleType, desde ancla: HKQueryAnchor?) async throws -> Cambios {
        try await withCheckedThrowingContinuation { continuacion in
            let consulta = HKAnchoredObjectQuery(type: tipo, predicate: nil, anchor: ancla, limit: HKObjectQueryNoLimit) { _, muestras, borradas, nueva, error in
                if let error {
                    continuacion.resume(throwing: error)
                } else {
                    continuacion.resume(returning: Cambios(muestras: muestras ?? [], borradas: (borradas ?? []).map(\.uuid), ancla: nueva))
                }
            }
            salud.execute(consulta)
        }
    }

    static func codificar(_ ancla: HKQueryAnchor) throws -> Data {
        try NSKeyedArchiver.archivedData(withRootObject: ancla, requiringSecureCoding: true)
    }

    static func decodificar(_ datos: Data) throws -> HKQueryAnchor? {
        try NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: datos)
    }
}
