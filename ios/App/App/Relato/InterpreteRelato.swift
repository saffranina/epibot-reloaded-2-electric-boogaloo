import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Lo que dice una frase que las reglas de la app no entendieron. `medida` es «ninguna» si no habla de cómo está.
struct Mencion: Equatable {
    let medida: String
    let zona: String
    let nivel: String
}

enum ErrorRelato: Error { case noDisponible, consulta }

/// Clasifica frases sueltas de «Mi día» con el modelo de Apple que corre dentro del iPhone (Apple Intelligence).
/// Nunca usa el de los servidores de Apple: el texto no sale del teléfono.
/// Las reglas de `relato.js` leen lo claro; acá solo llega lo que no entendieron. El número lo pone la app con
/// una tabla fija, y todo se revisa antes de guardar.
enum InterpreteRelato {
    static func estado() -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, macOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available: return SystemLanguageModel.default.supportsLocale(Locale(identifier: "es_ES")) ? "disponible" : "sin-idioma"
            case .unavailable(.appleIntelligenceNotEnabled): return "apagada"
            case .unavailable(.modelNotReady): return "descargando"
            default: return "no-disponible"
            }
        }
        #endif
        return "no-disponible"
    }

    static func clasificar(_ frase: String) async throws -> Mencion {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, macOS 26.0, *), estado() == "disponible" { return try await preguntar(frase) }
        #endif
        throw ErrorRelato.noDisponible
    }
}

#if canImport(FoundationModels)
@available(iOS 26.0, macOS 26.0, *)
extension InterpreteRelato {
    @Generable
    enum Medida: String, CaseIterable {
        case ninguna, dolor, hambre, pensarEnComida, antojos, nauseas, colicos, urgencia, gases, somnolencia, nieblaMental
        // Los estados con dos caras van por separado, tal como ella lo dice. La app los convierte a una sola escala.
        case tristeza, alegria, cansancio, energia, desconcentracion, concentracion, desgano, motivacion
    }

    @Generable
    enum Nivel: String, CaseIterable { case nada, apenas, poco, moderado, bastante, mucho, maximo }

    /// Primero decide de qué habla la frase; recién después, qué medida es. Sin este paso le pone un ánimo a todo.
    @Generable
    enum Tema: String, CaseIterable { case algoQueHizo, algoQuePaso, otraPersonaOAnimal, lugarClimaOCosa, comidaQueComio, sensacionDeSuCuerpo, suEstadoDeAnimo }

    @Generable
    struct Lectura {
        @Guide(description: "De qué habla la frase, tal como está escrita")
        let tema: Tema
        @Guide(description: "Qué dice la frase sobre el cuerpo o el estado de ella. «ninguna» si cuenta otra cosa")
        let medida: Medida
        @Guide(description: "Solo si es dolor: la parte del cuerpo. Si no, vacío")
        let zona: String
        @Guide(description: "Con cuánta intensidad lo dice")
        let nivel: Nivel
    }

    static let instrucciones = """
    Clasificas una frase suelta del diario de una mujer rioplatense.

    Primero el tema, según lo que la frase dice literalmente:
    algoQueHizo: una actividad, trámite, trabajo o salida. algoQuePaso: un hecho. otraPersonaOAnimal: habla de alguien más. lugarClimaOCosa: describe un lugar, el tiempo o un objeto. comidaQueComio: qué comió.
    sensacionDeSuCuerpo: dice qué siente su cuerpo: dolor, cansancio, hambre, sueño, náuseas, hinchazón, cabeza confusa. suEstadoDeAnimo: dice que está triste, contenta, con o sin ganas.
    No deduzcas cómo se habrá sentido: si la frase no lo dice, el tema es otro.

    Después la medida. Si el tema no es sensacionDeSuCuerpo ni suEstadoDeAnimo, la medida es ninguna.
    dolor: algo del cuerpo le duele, también dicho con imágenes. hambre: ganas de comer. pensarEnComida: no deja de pensar en comida. urgencia: tener que ir al baño ya. gases: hinchazón. somnolencia: se duerme despierta. nieblaMental: no puede pensar claro.
    tristeza. alegria: contenta. cansancio: sin energía. desconcentracion: no puede concentrarse. desgano: sin ganas de hacer cosas.

    Ejemplos:
    Lavé la ropa → algoQueHizo, ninguna
    Se rompió el lavarropas → algoQuePaso, ninguna
    Mi jefe estaba insoportable → otraPersonaOAnimal, ninguna
    El café estaba riquísimo → lugarClimaOCosa, ninguna
    Cené tarta de zapallo → comidaQueComio, ninguna
    El hombro me tiene loca → sensacionDeSuCuerpo, dolor, hombro, mucho
    Me quedé sin nafta a media tarde → sensacionDeSuCuerpo, cansancio, mucho
    Tengo un agujero en la panza → sensacionDeSuCuerpo, hambre, mucho
    Cabeceaba en el colectivo → sensacionDeSuCuerpo, somnolencia, bastante
    Ando por el piso → suEstadoDeAnimo, tristeza, mucho
    """

    static func preguntar(_ frase: String) async throws -> Mencion {
        let modelo = SystemLanguageModel(guardrails: .permissiveContentTransformations)
        let sesion = LanguageModelSession(model: modelo, instructions: instrucciones)
        let r = try await sesion.respond(to: frase, generating: Lectura.self, options: GenerationOptions(sampling: .greedy)).content
        guard r.tema == .sensacionDeSuCuerpo || r.tema == .suEstadoDeAnimo else { return Mencion(medida: "ninguna", zona: "", nivel: "nada") }
        return Mencion(medida: r.medida.rawValue, zona: r.medida == .dolor ? r.zona : "", nivel: r.nivel.rawValue)
    }
}
#endif

#if DEBUG
extension InterpreteRelato {
    static func probar() {
        Task {
            print("IA estado:", estado())
            for frase in ["La rodilla me está matando", "se me caían las lágrimas", "me partía la cabeza", "Fui al súper con Ana", "se cortó la luz", "terminé el informe"] {
                let inicio = Date()
                do {
                    let m = try await clasificar(frase)
                    print("IA", frase, "->", m.medida, m.zona, m.nivel, String(format: "%.1f s", Date().timeIntervalSince(inicio)))
                } catch { print("IA", frase, "-> ERROR", error) }
            }
            print("IA fin")
        }
    }
}
#endif
