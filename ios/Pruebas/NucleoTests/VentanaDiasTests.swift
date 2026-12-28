import XCTest
@testable import Nucleo

final class VentanaDiasTests: XCTestCase {
    private func instante(_ texto: String) -> Date { ISO8601DateFormatter().date(from: texto)! }
    private func zona(_ nombre: String) -> TimeZone { TimeZone(identifier: nombre)! }

    func testSieteDiasLocalesTerminandoHoy() {
        // 01:30 UTC del 10 todavía es el día 9 en Montevideo.
        let v = VentanaDias(dias: 7, ahora: instante("2026-01-10T01:30:00Z"), zona: zona("America/Montevideo"))!
        XCTAssertEqual(v.fechas, ["2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09"])
        XCTAssertEqual(v.inicio, instante("2026-01-03T03:00:00Z"))
        XCTAssertEqual(v.ancla, v.inicio)
    }

    func testCruzaElCambioDeHorarioSinSaltarNiRepetirDias() {
        let v = VentanaDias(dias: 7, ahora: instante("2026-03-10T15:00:00Z"), zona: zona("America/New_York"))!
        XCTAssertEqual(v.fechas, ["2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07", "2026-03-08", "2026-03-09", "2026-03-10"])
        XCTAssertEqual(v.inicio, instante("2026-03-04T05:00:00Z"))
    }

    func testSiLaMedianocheNoExisteElAnclaRetrocede() {
        // En Santiago, el 6 de septiembre de 2026 empieza a la 01:00.
        let v = VentanaDias(dias: 2, ahora: instante("2026-09-07T15:00:00Z"), zona: zona("America/Santiago"))!
        XCTAssertEqual(v.fechas, ["2026-09-06", "2026-09-07"])
        XCTAssertEqual(v.calendario.component(.hour, from: v.inicio), 1)
        XCTAssertEqual(v.calendario.component(.hour, from: v.ancla), 0)
        XCTAssertEqual(v.fecha(de: v.ancla), "2026-09-05")
    }

    func testSinMuestrasQuedaNilYCeroQuedaCero() {
        let v = VentanaDias(dias: 3, ahora: instante("2026-01-10T15:00:00Z"), zona: zona("America/Montevideo"))!
        XCTAssertEqual(v.componer(["2026-01-08": 0, "2026-01-10": 1234.6]), [
            PasosDia(fecha: "2026-01-08", pasos: 0, parcial: false),
            PasosDia(fecha: "2026-01-09", pasos: nil, parcial: false),
            PasosDia(fecha: "2026-01-10", pasos: 1235, parcial: true)
        ])
    }

    func testRechazaCantidadesFueraDeRango() {
        XCTAssertNil(VentanaDias(dias: 0))
        XCTAssertNil(VentanaDias(dias: 367))
    }

    func testProveedorSimuladoIncluyeUnDiaSinDatos() async throws {
        let p = ProveedorSimulado()
        let antes = try await p.estado()
        XCTAssertEqual(antes, .porConectar)
        try await p.conectar()
        let dias = try await p.pasosDiarios(VentanaDias(dias: 7)!)
        XCTAssertEqual(dias.map(\.pasos), [6200, 2800, 4100, nil, 3500, 0, 5200])
        XCTAssertEqual(dias.map(\.parcial), [false, false, false, false, false, false, true])
    }
}
