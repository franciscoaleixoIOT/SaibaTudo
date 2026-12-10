package net.saibatudo.quimica.domain.calc

/** ΔTb/ΔTf em K; [erro] = 'kb'/'kf', 'm' ou 'i'. */
data class ResultadoDelta(val ok: Boolean, val delta: Double = 0.0, val erro: String? = null)

/** Pressão osmótica em Pa; [erro] = 'M', 'T', 'i' ou 'R'. */
data class ResultadoPi(val ok: Boolean, val piPa: Double = 0.0, val erro: String? = null)

/** Molalidade (mol/kg); [erro] = 'n', 'massa', 'M' ou 'massaSolvente'. */
data class ResultadoMolalidade(val ok: Boolean, val m: Double = 0.0, val n: Double = 0.0, val erro: String? = null)

/** Massa molar por crioscopia (g/mol); [erro] = 'kf', 'massa', 'massaSolvente', 'dTf' ou 'i'. */
data class ResultadoMassaMolarCrioscopia(val ok: Boolean, val molar: Double = 0.0, val erro: String? = null)

/** Fator de van't Hoff ideal; [erro] = 'formula', 'hidrato', 'naoBinaria' ou 'semCategoria' (com [faltam]). */
data class ResultadoI(val ok: Boolean, val i: Int = 0, val origem: String? = null, val erro: String? = null, val faltam: List<String> = emptyList())

/**
 * Propriedades coligativas, espelho de web/src/quimica/js/calc/coligativas.js: ΔTb = Kb·m·i, ΔTf = Kf·m·i,
 * π = M·R·T·i (M em mol/L → mol/m³, π em Pa) e o fator de van't Hoff i (ideal para binários iônicos: soma dos átomos,
 * dissociação completa — hipótese didática; haletos de hidrogênio e fórmulas de 3+ elementos exigem i informado).
 * Kb/Kf da água e R vêm do pacote (regras.coligativas.agua e constantes.json, citados). Funções PURAS.
 * Paridade conferida por contracts/calc_golden_cases.json (CalculadorasQ2Test).
 */
object Coligativas {

    private fun positivo(x: Double?) = x != null && x.isFinite() && x > 0
    private fun fatorIValido(i: Double) = i.isFinite() && i >= 1

    /** Ebulioscopia: ΔTb = Kb·m·i (K). */
    fun deltaTb(kb: Double, m: Double, i: Double = 1.0): ResultadoDelta {
        if (!positivo(kb)) return ResultadoDelta(false, erro = "kb")
        if (!positivo(m)) return ResultadoDelta(false, erro = "m")
        if (!fatorIValido(i)) return ResultadoDelta(false, erro = "i")
        return ResultadoDelta(true, kb * m * i)
    }

    /** Crioscopia: ΔTf = Kf·m·i (módulo do abaixamento, K). */
    fun deltaTf(kf: Double, m: Double, i: Double = 1.0): ResultadoDelta {
        if (!positivo(kf)) return ResultadoDelta(false, erro = "kf")
        if (!positivo(m)) return ResultadoDelta(false, erro = "m")
        if (!fatorIValido(i)) return ResultadoDelta(false, erro = "i")
        return ResultadoDelta(true, kf * m * i)
    }

    /** Pressão osmótica: π = M·R·T·i, com M em mol/L (×1000 → mol/m³) e π em Pa. */
    fun pressaoOsmotica(molar: Double, t: Double, i: Double = 1.0, r: Double): ResultadoPi {
        if (!positivo(molar)) return ResultadoPi(false, erro = "M")
        if (!positivo(t)) return ResultadoPi(false, erro = "T")
        if (!fatorIValido(i)) return ResultadoPi(false, erro = "i")
        if (!positivo(r)) return ResultadoPi(false, erro = "R")
        return ResultadoPi(true, molar * 1000 * r * t * i)
    }

    /** Molalidade: m = n/(massa do solvente em kg). */
    fun molalidade(n: Double, massaSolventeKg: Double): ResultadoMolalidade {
        if (!positivo(n)) return ResultadoMolalidade(false, erro = "n")
        if (!positivo(massaSolventeKg)) return ResultadoMolalidade(false, erro = "massaSolvente")
        return ResultadoMolalidade(true, n / massaSolventeKg, n)
    }

    /** Molalidade a partir da massa do soluto: n = massa/M; m = n/(kg de solvente). */
    fun molalidadeDeMassa(massaG: Double, molar: Double, massaSolventeKg: Double): ResultadoMolalidade {
        if (!positivo(massaG)) return ResultadoMolalidade(false, erro = "massa")
        if (!positivo(molar)) return ResultadoMolalidade(false, erro = "M")
        if (!positivo(massaSolventeKg)) return ResultadoMolalidade(false, erro = "massaSolvente")
        val n = massaG / molar
        return ResultadoMolalidade(true, n / massaSolventeKg, n)
    }

    /** Massa molar do soluto por crioscopia: M = Kf·massaSoluto/(ΔTf·kgSolvente·i), em g/mol. */
    fun massaMolarPorCrioscopia(kf: Double, massaSolutoG: Double, massaSolventeKg: Double, dTf: Double, i: Double = 1.0): ResultadoMassaMolarCrioscopia {
        if (!positivo(kf)) return ResultadoMassaMolarCrioscopia(false, erro = "kf")
        if (!positivo(massaSolutoG)) return ResultadoMassaMolarCrioscopia(false, erro = "massa")
        if (!positivo(massaSolventeKg)) return ResultadoMassaMolarCrioscopia(false, erro = "massaSolvente")
        if (!positivo(dTf)) return ResultadoMassaMolarCrioscopia(false, erro = "dTf")
        if (!fatorIValido(i)) return ResultadoMassaMolarCrioscopia(false, erro = "i")
        return ResultadoMassaMolarCrioscopia(true, (kf * massaSolutoG) / (dTf * massaSolventeKg * i))
    }

    /**
     * Fator de van't Hoff IDEAL de um composto binário: metal + não metal → soma dos átomos ('binariaIonica');
     * não metal + não metal → 1 ('molecular'), exceto os haletos de hidrogênio 1:1 (HCl, HBr, HI: ácidos fortes).
     * [categoriaDe]: categoria do pacote por símbolo; sem ela, 'semCategoria'.
     */
    fun iIdeal(formula: String, categoriaDe: (String) -> String?, simbolosValidos: Set<String>? = null): ResultadoI {
        val bruto = formula.trim()
        if (bruto.isEmpty()) return ResultadoI(false, erro = "formula")
        if (Regex("[·•]").containsMatchIn(bruto) || Regex("""\.\d*[A-Z(]""").containsMatchIn(bruto)) return ResultadoI(false, erro = "hidrato")
        val f = try {
            FormulaQuimica.analisar(bruto, simbolosValidos)
        } catch (e: CalculoInvalido) {
            return ResultadoI(false, erro = "formula")
        }
        if (f.carga != 0) return ResultadoI(false, erro = "naoBinaria")
        val els = f.contagem.keys.toList()
        if (els.size != 2) return ResultadoI(false, erro = "naoBinaria")
        val classes = els.map { s ->
            val cat = categoriaDe(s)
            when {
                cat == null -> null
                cat == "gas_nobre" -> "gasNobre"
                cat in Nox.CATEGORIAS_METAL -> "metal"
                else -> "naoMetal"
            }
        }
        val faltam = els.filterIndexed { k, _ -> classes[k] == null }
        if (faltam.isNotEmpty()) return ResultadoI(false, erro = "semCategoria", faltam = faltam)
        if ("gasNobre" in classes || classes.all { it == "metal" }) return ResultadoI(false, erro = "naoBinaria")
        if ("metal" in classes) return ResultadoI(true, f.contagem.values.sum(), "binariaIonica")
        val halogenio = els.find { it in setOf("Cl", "Br", "I") }
        if ("H" in els && halogenio != null && f.contagem["H"] == 1 && f.contagem[halogenio] == 1) return ResultadoI(false, erro = "naoBinaria")
        return ResultadoI(true, 1, "molecular")
    }
}
