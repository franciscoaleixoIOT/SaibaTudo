package net.saibatudo.quimica

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import net.saibatudo.quimica.domain.calc.Cinetica
import net.saibatudo.quimica.domain.calc.Coligativas
import net.saibatudo.quimica.domain.calc.Eletroquimica
import net.saibatudo.quimica.domain.calc.PotencialPar
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.ln

/**
 * Calculadoras Q2 (cinética, eletroquímica e coligativas): os MESMOS casos do contrato numérico compartilhado com o
 * site (contracts/calc_golden_cases.json → web/test/calc-q2.test.mjs), conferindo a paridade Kotlin × JS com tolerância
 * relativa. Espelhos: domain/calc/Cinetica.kt, Eletroquimica.kt e Coligativas.kt.
 */
class CalculadorasQ2Test {

    private val arquivo = File(TestData.contratos, "calc_golden_cases.json")

    private fun JsonObject.d(chave: String): Double? =
        get(chave)?.takeIf { !it.isJsonNull }?.asDouble

    private fun JsonObject.dObrig(chave: String): Double = d(chave) ?: error("entrada sem $chave")

    private fun JsonObject.s(chave: String): String? =
        get(chave)?.takeIf { !it.isJsonNull }?.asString

    private fun potenciais(e: JsonObject): List<PotencialPar> =
        e.getAsJsonArray("potenciais").map { it.asJsonObject }.map { PotencialPar(it.get("simbolo").asString, it.get("par").asString, it.get("E0V").asDouble) }

    /** Resultado do caso como mapa (ok + campos conferidos), na mesma forma do JS. */
    private fun executar(calc: String, funcao: String, e: JsonObject): Map<String, Any?> = when (calc) {
        "cinetica" -> when (funcao) {
            "meiaVida" -> Cinetica.meiaVida(e.dObrig("ordem").toInt(), e.dObrig("k"), e.d("C0")).let { mapOf("ok" to it.ok, "ordem" to it.ordem, "t12" to it.t12, "erro" to it.erro) }
            "velocidade" -> Cinetica.velocidade(e.dObrig("ordem").toInt(), e.dObrig("k"), e.dObrig("C")).let { mapOf("ok" to it.ok, "v" to it.v, "erro" to it.erro) }
            "concentracaoAposTempo" -> Cinetica.concentracaoAposTempo(e.dObrig("ordem").toInt(), e.dObrig("k"), e.dObrig("C0"), e.dObrig("t")).let { mapOf("ok" to it.ok, "C" to it.c, "erro" to it.erro) }
            "tempoParaConcentracao" -> Cinetica.tempoParaConcentracao(e.dObrig("ordem").toInt(), e.dObrig("k"), e.dObrig("C0"), e.dObrig("C")).let { mapOf("ok" to it.ok, "t" to it.t, "erro" to it.erro) }
            "arrhenius" -> Cinetica.arrhenius(e.dObrig("A"), e.dObrig("Ea"), e.dObrig("T"), e.dObrig("R")).let { mapOf("ok" to it.ok, "k" to it.k, "erro" to it.erro) }
            "arrheniusDoisPontos" -> Cinetica.arrheniusDoisPontos(e.dObrig("k1"), e.dObrig("T1"), e.dObrig("k2"), e.dObrig("T2"), e.dObrig("R")).let { mapOf("ok" to it.ok, "Ea" to it.ea, "erro" to it.erro) }
            "k2DeArrhenius" -> Cinetica.k2DeArrhenius(e.dObrig("k1"), e.dObrig("T1"), e.dObrig("T2"), e.dObrig("Ea"), e.dObrig("R")).let { mapOf("ok" to it.ok, "k2" to it.k2, "erro" to it.erro) }
            else -> error("função desconhecida: $funcao")
        }
        "eletroquimica" -> when (funcao) {
            "potencialCelula" -> Eletroquimica.potencialCelula(e.s("catodo")!!, e.s("anodo")!!, potenciais(e)).let { mapOf("ok" to it.ok, "E0cel" to it.e0cel, "espontanea" to it.espontanea, "erro" to it.erro, "faltam" to it.faltam) }
            "eletrodosEspontaneos" -> Eletroquimica.eletrodosEspontaneos(e.s("a")!!, e.s("b")!!, potenciais(e)).let { mapOf("ok" to it.ok, "catodo" to it.catodo, "anodo" to it.anodo, "erro" to it.erro, "faltam" to it.faltam) }
            "nernst" -> Eletroquimica.nernst(e.dObrig("E0"), e.dObrig("n"), e.dObrig("Q"), e.dObrig("T"), e.dObrig("R"), e.dObrig("F")).let { mapOf("ok" to it.ok, "E" to it.e, "fatorLog10" to it.fatorLog10, "erro" to it.erro) }
            "fatorNernst" -> Eletroquimica.fatorNernst(e.dObrig("T"), e.dObrig("R"), e.dObrig("F")).let { mapOf("ok" to it.ok, "ln" to it.ln, "log10" to it.log10, "erro" to it.erro) }
            "faraday" -> Eletroquimica.faraday(e.dObrig("M"), e.dObrig("n"), e.dObrig("F"), e.d("I"), e.d("t"), e.d("m")).let { mapOf("ok" to it.ok, "Q" to it.q, "m" to it.m, "I" to it.i, "t" to it.t, "molEletrons" to it.molEletrons, "mol" to it.mol, "erro" to it.erro) }
            else -> error("função desconhecida: $funcao")
        }
        "coligativas" -> when (funcao) {
            "deltaTb" -> Coligativas.deltaTb(e.dObrig("kb"), e.dObrig("m"), e.d("i") ?: 1.0).let { mapOf("ok" to it.ok, "dTb" to it.delta, "erro" to it.erro) }
            "deltaTf" -> Coligativas.deltaTf(e.dObrig("kf"), e.dObrig("m"), e.d("i") ?: 1.0).let { mapOf("ok" to it.ok, "dTf" to it.delta, "erro" to it.erro) }
            "pressaoOsmotica" -> Coligativas.pressaoOsmotica(e.dObrig("M"), e.dObrig("T"), e.d("i") ?: 1.0, e.dObrig("R")).let { mapOf("ok" to it.ok, "piPa" to it.piPa, "erro" to it.erro) }
            "molalidade" -> Coligativas.molalidade(e.dObrig("n"), e.dObrig("massaSolventeKg")).let { mapOf("ok" to it.ok, "m" to it.m, "erro" to it.erro) }
            "molalidadeDeMassa" -> Coligativas.molalidadeDeMassa(e.dObrig("massaG"), e.dObrig("M"), e.dObrig("massaSolventeKg")).let { mapOf("ok" to it.ok, "m" to it.m, "n" to it.n, "erro" to it.erro) }
            "massaMolarPorCrioscopia" -> Coligativas.massaMolarPorCrioscopia(e.dObrig("kf"), e.dObrig("massaSolutoG"), e.dObrig("massaSolventeKg"), e.dObrig("dTf"), e.d("i") ?: 1.0).let { mapOf("ok" to it.ok, "M" to it.molar, "erro" to it.erro) }
            "iIdeal" -> {
                val cats = e.getAsJsonObject("categorias").entrySet().associate { it.key to it.value.asString }
                Coligativas.iIdeal(e.s("formula")!!, { cats[it] }).let { mapOf("ok" to it.ok, "i" to it.i, "origem" to it.origem, "erro" to it.erro, "faltam" to it.faltam) }
            }
            else -> error("função desconhecida: $funcao")
        }
        else -> error("calculadora desconhecida: $calc")
    }

    @Test
    fun paridadeComOSiteEmTodosOsCasosDoContrato() {
        assumeTrue("contracts/calc_golden_cases.json ainda não existe", arquivo.isFile)
        val contrato = JsonParser.parseString(arquivo.readText()).asJsonObject
        val tol = contrato.get("tolerancia").asDouble
        val casos = contrato.getAsJsonArray("casos").map { it.asJsonObject }
        assertTrue("casos suficientes", casos.size >= 50)
        val falhas = mutableListOf<String>()
        for (c in casos) {
            val id = c.get("id").asString
            val r = executar(c.get("calc").asString, c.get("funcao").asString, c.getAsJsonObject("entrada"))
            for ((chave, esperado) in c.getAsJsonObject("esperado").entrySet()) {
                val atual = r[chave]
                val ok = when {
                    esperado.isJsonNull -> atual == null
                    esperado.isJsonArray -> atual is List<*> && atual.map { it.toString() } == esperado.asJsonArray.map { it.asString }
                    esperado.asJsonPrimitive.isBoolean -> atual == esperado.asBoolean
                    esperado.asJsonPrimitive.isNumber -> atual is Number && abs(atual.toDouble() - esperado.asDouble) <= tol * maxOf(1.0, abs(esperado.asDouble))
                    else -> atual?.toString() == esperado.asString
                }
                if (!ok) falhas += "$id.$chave: esperado=$esperado atual=$atual"
            }
        }
        assertTrue("Falhas de paridade (${falhas.size}):\n${falhas.joinToString("\n")}", falhas.isEmpty())
    }

    private fun perto(a: Double, b: Double, tol: Double = 1e-9) = abs(a - b) <= tol * maxOf(1.0, abs(b))

    @Test
    fun cineticaMeiaVidaOrdem1NaoDependeDeC0ELeisIntegradasFechamEmT12() {
        val k = 0.05
        val mv = Cinetica.meiaVida(1, k)
        assertTrue(mv.ok && perto(mv.t12, ln(2.0) / k))
        assertEquals(mv.t12, Cinetica.meiaVida(1, k, 99.0).t12, 0.0)
        for (ordem in 0..2) {
            val c0 = 0.8
            assertTrue(perto(Cinetica.concentracaoAposTempo(ordem, k, c0, 0.0).c, c0))
            val t12 = Cinetica.meiaVida(ordem, k, c0).t12
            assertTrue("ordem $ordem: C(t½) = C0/2", perto(Cinetica.concentracaoAposTempo(ordem, k, c0, t12).c, c0 / 2, 1e-8))
            assertTrue("ordem $ordem: tempo(C0/2) = t½", perto(Cinetica.tempoParaConcentracao(ordem, k, c0, c0 / 2).t, t12, 1e-8))
        }
        val r = 8.314462618
        val ea = Cinetica.arrheniusDoisPontos(1e-3, 300.0, 2e-3, 310.0, r).ea
        assertTrue(perto(Cinetica.k2DeArrhenius(1e-3, 300.0, 310.0, ea, r).k2, 2e-3, 1e-8))
        assertTrue(perto(Cinetica.arrhenius(1e13, 75000.0, 298.15, r).k, 1e13 * exp(-75000.0 / (r * 298.15))))
    }

    @Test
    fun eletroquimicaNernstQ1DevolveE0ECelulaEspontaneaFaradayIdaEVolta() {
        val r = 8.314462618
        val f = 96485.0
        assertTrue(perto(Eletroquimica.nernst(0.34, 2.0, 1.0, 298.15, r, f).e, 0.34))
        val fat = Eletroquimica.fatorNernst(298.15, r, f)
        assertTrue("fator ≈ 0,0592 V", abs(fat.log10 - 0.0592) < 0.0001)
        val pot = listOf(PotencialPar("Zn", "Zn²⁺/Zn", -0.7618), PotencialPar("Cu", "Cu²⁺/Cu", 0.337))
        val cel = Eletroquimica.potencialCelula("Cu", "Zn", pot)
        assertTrue(cel.ok && cel.espontanea && perto(cel.e0cel, 1.0988, 1e-6))
        val inv = Eletroquimica.potencialCelula("Zn", "Cu", pot)
        assertTrue(inv.ok && !inv.espontanea && perto(inv.e0cel, -cel.e0cel))
        val base = Eletroquimica.faraday(63.546, 2.0, f, i = 2.0, t = 1800.0)
        assertTrue(perto(base.q, 3600.0))
        assertTrue(perto(base.m, 63.546 * 2 * 1800 / (2 * f)))
        assertTrue(perto(Eletroquimica.faraday(63.546, 2.0, f, i = 2.0, massa = base.m).t, 1800.0, 1e-8))
        assertTrue(perto(Eletroquimica.faraday(63.546, 2.0, f, t = 1800.0, massa = base.m).i, 2.0, 1e-8))
    }

    @Test
    fun coligativasKbKfAguaPiEmPaEIdealBinario() {
        assertTrue(perto(Coligativas.deltaTb(0.512, 0.5, 2.0).delta, 0.512))
        assertTrue(perto(Coligativas.deltaTf(1.86, 0.5, 3.0).delta, 2.79))
        val r = 8.314462618
        assertTrue(perto(Coligativas.pressaoOsmotica(0.1, 298.15, 1.0, r).piPa, 0.1 * 1000 * r * 298.15))
        assertTrue(perto(Coligativas.massaMolarPorCrioscopia(1.86, 6.84, 0.1, 0.372).molar, 342.0, 1e-8))
        val cats = mapOf("Na" to "metal_alcalino", "Cl" to "halogenio", "Ca" to "metal_alcalino_terroso", "H" to "nao_metal", "O" to "nao_metal", "C" to "nao_metal")
        assertEquals(2, Coligativas.iIdeal("NaCl", { cats[it] }).i)
        assertEquals(3, Coligativas.iIdeal("CaCl2", { cats[it] }).i)
        assertEquals(1, Coligativas.iIdeal("H2O", { cats[it] }).i)
        assertEquals("naoBinaria", Coligativas.iIdeal("HCl", { cats[it] }).erro)
        assertEquals("naoBinaria", Coligativas.iIdeal("C6H12O6", { cats[it] }).erro)
        assertEquals("hidrato", Coligativas.iIdeal("CuSO4·5H2O", { cats[it] }).erro)
    }

    @Test
    fun validacaoNenhumNumeroDeEntradaInvalida() {
        assertEquals("ordem", Cinetica.meiaVida(3, 0.05).erro)
        assertEquals("k", Cinetica.meiaVida(1, 0.0).erro)
        assertEquals("C0", Cinetica.meiaVida(2, 0.1).erro)
        assertEquals("tempoEsgota", Cinetica.concentracaoAposTempo(0, 0.02, 0.5, 100.0).erro)
        assertEquals("temperaturasIguais", Cinetica.arrheniusDoisPontos(1e-3, 300.0, 2e-3, 300.0, 8.314).erro)
        assertEquals("T", Cinetica.arrhenius(1e13, 75000.0, 0.0, 8.314).erro)
        assertEquals("n", Eletroquimica.nernst(1.1, 2.5, 1.0, 298.0, 8.314, 96485.0).erro)
        assertEquals("Q", Eletroquimica.nernst(1.1, 2.0, 0.0, 298.0, 8.314, 96485.0).erro)
        assertEquals("umaIncognita", Eletroquimica.faraday(63.546, 2.0, 96485.0, i = 2.0).erro)
        assertEquals("semPotencial", Eletroquimica.potencialCelula("Cu", "Xx", emptyList()).erro)
        assertEquals("i", Coligativas.deltaTb(0.512, 0.5, 0.0).erro)
        assertEquals("T", Coligativas.pressaoOsmotica(0.1, 0.0, 1.0, 8.314).erro)
        assertEquals("massaSolvente", Coligativas.molalidade(0.1, 0.0).erro)
        assertEquals("dTf", Coligativas.massaMolarPorCrioscopia(1.86, 1.0, 1.0, 0.0).erro)
    }
}
