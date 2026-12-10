package net.saibatudo.quimica.domain.calc

import kotlin.math.exp
import kotlin.math.ln

/** Meia-vida: [t12] no tempo da unidade de k; [erro] = 'ordem', 'k' ou 'C0'. */
data class ResultadoMeiaVida(val ok: Boolean, val ordem: Int = 0, val t12: Double = 0.0, val erro: String? = null)

/** Velocidade instantânea v = k·C^ordem; [erro] = 'ordem', 'k' ou 'C'. */
data class ResultadoVelocidade(val ok: Boolean, val v: Double = 0.0, val erro: String? = null)

/** Concentração após o tempo t (lei integrada); [erro] = 'ordem', 'k', 'C0', 't' ou 'tempoEsgota'. */
data class ResultadoConcentracao(val ok: Boolean, val c: Double = 0.0, val erro: String? = null)

/** Tempo para C0 → C; [erro] = 'ordem', 'k', 'C0', 'C' ou 'CnaoDecresce'. */
data class ResultadoTempoCalculo(val ok: Boolean, val t: Double = 0.0, val erro: String? = null)

/** Arrhenius k = A·exp(−Ea/(R·T)); [erro] = 'A', 'Ea', 'T' ou 'R'. */
data class ResultadoArrhenius(val ok: Boolean, val k: Double = 0.0, val expoente: Double = 0.0, val erro: String? = null)

/** Ea por dois pontos (J/mol); [erro] = 'k1', 'k2', 'T1', 'T2', 'R' ou 'temperaturasIguais'. */
data class ResultadoEa(val ok: Boolean, val ea: Double = 0.0, val erro: String? = null)

/** k2 por Arrhenius; [erro] = 'k1', 'T1', 'T2', 'Ea' ou 'R'. */
data class ResultadoK2(val ok: Boolean, val k2: Double = 0.0, val erro: String? = null)

/**
 * Cinética química, espelho de web/src/quimica/js/calc/cinetica.js: lei de velocidade integrada (ordens 0, 1 e 2),
 * meia-vida (ordem 1: ln2/k), velocidade instantânea e Arrhenius (k = A·exp(−Ea/(R·T)); dois pontos:
 * ln(k2/k1) = −Ea/R·(1/T2 − 1/T1)). Funções PURAS: concentração em mol/L, tempo em s, Ea em J/mol, T em K,
 * R em J·mol⁻¹·K⁻¹ (pacote). Paridade conferida por contracts/calc_golden_cases.json (CalculadorasQ2Test).
 */
object Cinetica {

    private fun positivo(x: Double?) = x != null && x.isFinite() && x > 0
    private fun finito(x: Double?) = x != null && x.isFinite()

    /** Ordem da reação: 0, 1 ou 2. */
    fun ordemValida(ordem: Int) = ordem == 0 || ordem == 1 || ordem == 2

    /** Meia-vida: ordem 0 → C0/(2k); ordem 1 → ln2/k (independente de C0); ordem 2 → 1/(k·C0). */
    fun meiaVida(ordem: Int, k: Double, c0: Double? = null): ResultadoMeiaVida {
        if (!ordemValida(ordem)) return ResultadoMeiaVida(false, erro = "ordem")
        if (!positivo(k)) return ResultadoMeiaVida(false, erro = "k")
        if (ordem != 1 && !positivo(c0)) return ResultadoMeiaVida(false, erro = "C0")
        val t12 = when (ordem) {
            0 -> c0!! / (2 * k)
            1 -> ln(2.0) / k
            else -> 1 / (k * c0!!)
        }
        return ResultadoMeiaVida(true, ordem, t12)
    }

    /** Velocidade instantânea: v = k·C^ordem (ordem 0: v = k). */
    fun velocidade(ordem: Int, k: Double, c: Double): ResultadoVelocidade {
        if (!ordemValida(ordem)) return ResultadoVelocidade(false, erro = "ordem")
        if (!positivo(k)) return ResultadoVelocidade(false, erro = "k")
        if (!finito(c) || c < 0) return ResultadoVelocidade(false, erro = "C")
        val v = when (ordem) {
            0 -> k
            1 -> k * c
            else -> k * c * c
        }
        return ResultadoVelocidade(true, v)
    }

    /** Lei integrada: ordem 0: C = C0 − k·t; ordem 1: C = C0·exp(−k·t); ordem 2: C = 1/(1/C0 + k·t). */
    fun concentracaoAposTempo(ordem: Int, k: Double, c0: Double, t: Double): ResultadoConcentracao {
        if (!ordemValida(ordem)) return ResultadoConcentracao(false, erro = "ordem")
        if (!positivo(k)) return ResultadoConcentracao(false, erro = "k")
        if (!positivo(c0)) return ResultadoConcentracao(false, erro = "C0")
        if (!finito(t) || t < 0) return ResultadoConcentracao(false, erro = "t")
        if (ordem == 0) {
            val c = c0 - k * t
            if (c < 0) return ResultadoConcentracao(false, erro = "tempoEsgota")
            return ResultadoConcentracao(true, c)
        }
        val c = if (ordem == 1) c0 * exp(-k * t) else 1 / (1 / c0 + k * t)
        return ResultadoConcentracao(true, c)
    }

    /** Tempo para a concentração cair de C0 para C (C < C0). */
    fun tempoParaConcentracao(ordem: Int, k: Double, c0: Double, c: Double): ResultadoTempoCalculo {
        if (!ordemValida(ordem)) return ResultadoTempoCalculo(false, erro = "ordem")
        if (!positivo(k)) return ResultadoTempoCalculo(false, erro = "k")
        if (!positivo(c0)) return ResultadoTempoCalculo(false, erro = "C0")
        if (!positivo(c)) return ResultadoTempoCalculo(false, erro = "C")
        if (!(c < c0)) return ResultadoTempoCalculo(false, erro = "CnaoDecresce")
        val t = when (ordem) {
            0 -> (c0 - c) / k
            1 -> ln(c0 / c) / k
            else -> (1 / c - 1 / c0) / k
        }
        return ResultadoTempoCalculo(true, t)
    }

    /** Arrhenius: k = A·exp(−Ea/(R·T)). A na mesma unidade de k; Ea em J/mol; T em K; R do pacote. */
    fun arrhenius(a: Double, ea: Double, t: Double, r: Double): ResultadoArrhenius {
        if (!positivo(a)) return ResultadoArrhenius(false, erro = "A")
        if (!finito(ea) || ea < 0) return ResultadoArrhenius(false, erro = "Ea")
        if (!positivo(t)) return ResultadoArrhenius(false, erro = "T")
        if (!positivo(r)) return ResultadoArrhenius(false, erro = "R")
        val expoente = -ea / (r * t)
        val k = a * exp(expoente)
        if (!k.isFinite()) return ResultadoArrhenius(false, erro = "Ea")
        return ResultadoArrhenius(true, k, expoente)
    }

    /** Arrhenius por dois pontos: Ea = R·ln(k2/k1)/(1/T1 − 1/T2), em J/mol. */
    fun arrheniusDoisPontos(k1: Double, t1: Double, k2: Double, t2: Double, r: Double): ResultadoEa {
        if (!positivo(k1)) return ResultadoEa(false, erro = "k1")
        if (!positivo(k2)) return ResultadoEa(false, erro = "k2")
        if (!positivo(t1)) return ResultadoEa(false, erro = "T1")
        if (!positivo(t2)) return ResultadoEa(false, erro = "T2")
        if (!positivo(r)) return ResultadoEa(false, erro = "R")
        if (t1 == t2) return ResultadoEa(false, erro = "temperaturasIguais")
        val ea = (r * ln(k2 / k1)) / (1 / t1 - 1 / t2)
        return ResultadoEa(true, ea)
    }

    /** k2 = k1·exp(−Ea/R·(1/T2 − 1/T1)). */
    fun k2DeArrhenius(k1: Double, t1: Double, t2: Double, ea: Double, r: Double): ResultadoK2 {
        if (!positivo(k1)) return ResultadoK2(false, erro = "k1")
        if (!positivo(t1)) return ResultadoK2(false, erro = "T1")
        if (!positivo(t2)) return ResultadoK2(false, erro = "T2")
        if (!finito(ea)) return ResultadoK2(false, erro = "Ea")
        if (!positivo(r)) return ResultadoK2(false, erro = "R")
        val k2 = k1 * exp((-ea / r) * (1 / t2 - 1 / t1))
        if (!k2.isFinite()) return ResultadoK2(false, erro = "Ea")
        return ResultadoK2(true, k2)
    }
}
