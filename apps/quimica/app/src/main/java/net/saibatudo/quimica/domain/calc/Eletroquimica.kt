package net.saibatudo.quimica.domain.calc

import kotlin.math.ln

/** Par da série de reatividade do pacote (regras.serieReatividadeMetais.potenciais): símbolo, par redox e E° em V. */
data class PotencialPar(val simbolo: String, val par: String, val e0v: Double)

/** Potencial-padrão da célula; [erro] = 'eletrodos' ou 'semPotencial' (com [faltam]). */
data class ResultadoCelula(
    val ok: Boolean, val e0cel: Double = 0.0, val catodo: PotencialPar? = null, val anodo: PotencialPar? = null,
    val espontanea: Boolean = false, val erro: String? = null, val faltam: List<String> = emptyList()
)

/** Papéis espontâneos de dois eletrodos; [erro] = 'eletrodos', 'semPotencial' (com [faltam]) ou 'iguais'. */
data class ResultadoEletrodos(val ok: Boolean, val catodo: String? = null, val anodo: String? = null, val erro: String? = null, val faltam: List<String> = emptyList())

/** Fatores de Nernst RT/F (ln) e RT·ln10/F (log10), em V; [erro] = 'T', 'R' ou 'F'. */
data class ResultadoFatorNernst(val ok: Boolean, val ln: Double = 0.0, val log10: Double = 0.0, val erro: String? = null)

/** Equação de Nernst; [erro] = 'E0', 'n', 'Q', 'T', 'R' ou 'F'. */
data class ResultadoNernst(val ok: Boolean, val e: Double = 0.0, val termo: Double = 0.0, val fatorLog10: Double = 0.0, val erro: String? = null)

/** Eletrólise (Faraday); [erro] = 'M', 'n', 'F', 'I', 't', 'm' ou 'umaIncognita'. */
data class ResultadoFaraday(
    val ok: Boolean, val q: Double = 0.0, val m: Double = 0.0, val i: Double = 0.0, val t: Double = 0.0,
    val molEletrons: Double = 0.0, val mol: Double = 0.0, val erro: String? = null
)

/**
 * Eletroquímica, espelho de web/src/quimica/js/calc/eletroquimica.js: Nernst (E = E° − (RT/(nF))·lnQ; a 298,15 K o
 * fator RT·ln10/F ≈ 0,0592 V dá E = E° − (0,0592/n)·logQ), potencial-padrão de célula (E°cátodo − E°ânodo, com os E°
 * do pacote) e eletrólise/Faraday (Q = I·t; m = M·I·t/(n·F)). Funções PURAS: E em V, T em K, R em J·mol⁻¹·K⁻¹,
 * F em C/mol (pacote), I em A, t em s, M em g/mol, m em g. Paridade: contracts/calc_golden_cases.json.
 */
object Eletroquimica {

    private fun positivo(x: Double?) = x != null && x.isFinite() && x > 0
    private fun finito(x: Double?) = x != null && x.isFinite()
    private fun inteiroPositivo(x: Double) = x.isFinite() && x == Math.floor(x) && x >= 1

    /** Fatores de Nernst a uma temperatura: RT/F (ln) e RT·ln10/F (log10), em V. */
    fun fatorNernst(t: Double, r: Double, f: Double): ResultadoFatorNernst {
        if (!positivo(t)) return ResultadoFatorNernst(false, erro = "T")
        if (!positivo(r)) return ResultadoFatorNernst(false, erro = "R")
        if (!positivo(f)) return ResultadoFatorNernst(false, erro = "F")
        return ResultadoFatorNernst(true, (r * t) / f, (r * t * ln(10.0)) / f)
    }

    /** Equação de Nernst: E = E° − (RT/(nF))·lnQ, com o termo subtraído e o fator da forma log10. */
    fun nernst(e0: Double, n: Double, q: Double, t: Double, r: Double, f: Double): ResultadoNernst {
        if (!finito(e0)) return ResultadoNernst(false, erro = "E0")
        if (!inteiroPositivo(n)) return ResultadoNernst(false, erro = "n")
        if (!positivo(q)) return ResultadoNernst(false, erro = "Q")
        val fat = fatorNernst(t, r, f)
        if (!fat.ok) return ResultadoNernst(false, erro = fat.erro)
        val termo = (fat.ln / n) * ln(q)
        return ResultadoNernst(true, e0 - termo, termo, fat.log10)
    }

    /** Potencial-padrão de um par da série do pacote, ou null. */
    fun potencialDe(potenciais: List<PotencialPar>, simbolo: String): PotencialPar? = potenciais.find { it.simbolo == simbolo }

    /** Potencial-padrão da célula: E°cel = E°(cátodo) − E°(ânodo); E° > 0 → espontânea (pilha). */
    fun potencialCelula(catodo: String, anodo: String, potenciais: List<PotencialPar>): ResultadoCelula {
        if (catodo == anodo) return ResultadoCelula(false, erro = "eletrodos")
        val pc = potencialDe(potenciais, catodo)
        val pa = potencialDe(potenciais, anodo)
        val faltam = listOf(catodo to pc, anodo to pa).filter { it.second == null }.map { it.first }
        if (faltam.isNotEmpty()) return ResultadoCelula(false, erro = "semPotencial", faltam = faltam)
        val e0cel = pc!!.e0v - pa!!.e0v
        return ResultadoCelula(true, e0cel, pc, pa, e0cel > 0)
    }

    /** Dois eletrodos sem papéis: o de MAIOR E° é o cátodo (célula espontânea). */
    fun eletrodosEspontaneos(a: String, b: String, potenciais: List<PotencialPar>): ResultadoEletrodos {
        if (a == b) return ResultadoEletrodos(false, erro = "eletrodos")
        val pa = potencialDe(potenciais, a)
        val pb = potencialDe(potenciais, b)
        val faltam = listOf(a to pa, b to pb).filter { it.second == null }.map { it.first }
        if (faltam.isNotEmpty()) return ResultadoEletrodos(false, erro = "semPotencial", faltam = faltam)
        if (pa!!.e0v == pb!!.e0v) return ResultadoEletrodos(false, erro = "iguais")
        return if (pa.e0v > pb.e0v) ResultadoEletrodos(true, a, b) else ResultadoEletrodos(true, b, a)
    }

    /**
     * Eletrólise (Faraday): Q = I·t; m = M·I·t/(n·F); mol de e⁻ = Q/F; mol de substância = Q/(n·F).
     * Exatamente UMA incógnita entre [massa] (m), [i] (corrente) e [t] (tempo); as outras duas dadas.
     */
    fun faraday(molar: Double, n: Double, f: Double, i: Double? = null, t: Double? = null, massa: Double? = null): ResultadoFaraday {
        if (!positivo(molar)) return ResultadoFaraday(false, erro = "M")
        if (!inteiroPositivo(n)) return ResultadoFaraday(false, erro = "n")
        if (!positivo(f)) return ResultadoFaraday(false, erro = "F")
        val faltam = listOf("I" to i, "t" to t, "m" to massa).filter { it.second == null }.map { it.first }
        if (faltam.size != 1) return ResultadoFaraday(false, erro = "umaIncognita")
        for ((nome, v) in listOf("I" to i, "t" to t, "m" to massa)) if (v != null && !positivo(v)) return ResultadoFaraday(false, erro = nome)
        val (ri, rt, rm) = when (faltam[0]) {
            "m" -> Triple(i!!, t!!, (molar * i * t) / (n * f))
            "I" -> Triple((massa!! * n * f) / (molar * t!!), t, massa)
            else -> Triple(i!!, (massa!! * n * f) / (molar * i), massa)
        }
        val q = ri * rt
        return ResultadoFaraday(true, q, rm, ri, rt, q / f, q / (n * f))
    }
}
