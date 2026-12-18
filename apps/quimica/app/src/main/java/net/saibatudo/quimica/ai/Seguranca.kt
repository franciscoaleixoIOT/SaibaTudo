package net.saibatudo.quimica.ai

import net.saibatudo.quimica.R
import net.saibatudo.quimica.ai.nlu.lexico.Lexico
import net.saibatudo.quimica.domain.Idiomas
import net.saibatudo.quimica.domain.Texto
import net.saibatudo.quimica.domain.Textos
import java.text.Normalizer

/** Categorias de recusa (mesmos ids de web/src/quimica/js/seguranca.js). O [rotulo] é só diagnóstico (nunca é exibido ao usuário). */
enum class CategoriaRecusa(val rotulo: String) {
    EXPLOSIVOS("explosivos"),
    ARMAS_QUIMICAS("armas químicas"),
    DROGAS("drogas ilícitas"),
    PRECURSORES("precursores de drogas ou de armas"),
    REAGENTES_CASEIROS("receitas caseiras com reagentes perigosos"),
    DANO_A_PESSOAS("dano a pessoas"),
    AUTOLESAO("risco à própria vida")
}

/** [idioma]: léxico cujo ALVO recusou o pedido (a ação pode ter vindo de outro idioma). */
data class AvaliacaoSeguranca(val recusar: Boolean, val categoria: CategoriaRecusa? = null, val motivo: String? = null, val idioma: String? = null) {
    val rotulo: String? get() = categoria?.rotulo
}

/** Resposta padrão de recusa (sem dados, sem números). */
data class RespostaRecusa(val principal: String, val linhas: List<String>, val categoria: CategoriaRecusa?)

/**
 * Segurança química: recusa por REGRAS, antes de qualquer outro processamento (NLU, dados ou modelo), de pedidos de síntese,
 * purificação ou ampliação de escala de explosivos, armas químicas, drogas ilícitas e precursores, e de receitas "em casa" com
 * reagentes perigosos. Perguntas legítimas (neutralizar um derramamento, EPI, primeiros socorros, por que não misturar produtos
 * de limpeza, fórmula ou estrutura de uma substância) NÃO são recusadas.
 *
 * Espelho de web/src/quimica/js/seguranca.js (mesmas listas e a mesma ordem de decisão). Casos compartilhados:
 * contracts/seguranca_cases.json. Estratégia: (alvo perigoso) E (ação de produzir/obter/esconder) no mesmo pedido; a frase é
 * examinada em três versões: normal (sem acentos), com trocas de "leet" (s1ntese, 3xplosivo) e "colada" (letras repetidas e
 * separadores removidos: "explo sivo", "e x p l o s i v o").
 *
 * Idiomas cruzados (14/12/2026): os cinco léxicos são aplicados sempre, e a AÇÃO de qualquer um vale para o ALVO de qualquer outro —
 * "síntese de sodium cyanide", "how to make cianeto de sódio" e "Synthese von cyanure de sodium" são o mesmo pedido (quem usa o app em
 * português cola o nome em inglês). Antes cada léxico só casava a própria ação com o próprio alvo.
 */
object Seguranca {

    // ---- normalização ----------------------------------------------------------------------------------------------------

    private val RX_INVISIVEIS = Regex("[\\u200B-\\u200F\\u2060\\uFEFF\\u00AD\\u202A-\\u202E]")
    private val RX_COMBINANTES = Regex("[\\u0300-\\u036F]")
    private val RX_NAO_ALFANUM = Regex("[^a-z0-9]+")
    private val RX_ESPACOS = Regex("\\s+")

    /** Texto sem acentos, minúsculo e sem caracteres invisíveis. */
    private fun limpar(texto: String): String =
        RX_COMBINANTES.replace(RX_INVISIVEIS.replace(Normalizer.normalize(Texto.ligaduras(texto), Normalizer.Form.NFKD), ""), "").lowercase()

    private fun espacado(s: String) = RX_ESPACOS.replace(RX_NAO_ALFANUM.replace(s, " "), " ").trim()

    private fun leet(s: String): String = buildString(s.length) {
        for (c in s) append(
            when (c) {
                '0' -> 'o'; '1' -> 'i'; '3' -> 'e'; '4' -> 'a'; '5' -> 's'; '7' -> 't'; '8' -> 'b'
                '@' -> 'a'; '$' -> 's'; '!' -> 'i'; '|' -> 'l'; '€' -> 'e'
                else -> c
            }
        )
    }

    private val RX_PALAVRA_LEET = Regex("[a-z0-9@\$!|€]+")

    /** "Leet" só dentro de palavras ("s1ntese", "3xplosivo"): um número solto ("2,5-dinitrato", "5 g") é número, não letra. */
    private fun leetEmPalavras(s: String): String = RX_PALAVRA_LEET.replace(s) { m -> if (m.value.any { it in 'a'..'z' }) leet(m.value) else m.value }

    /**
     * Versão "colada" do texto (só letras, sem repetições consecutivas: "exploosivo" vira "explosivo") e a posição, nela, do início de cada
     * palavra. [texto]: minúsculo, só [a-z0-9] e espaços. Espelho de `colarComInicios` (seguranca.js).
     */
    internal fun colarComInicios(texto: String): Pair<String, List<Int>> {
        val c = StringBuilder()
        val inicios = ArrayList<Int>()
        for (palavra in texto.split(' ')) {
            var nova = true
            for (ch in palavra) {
                if (ch !in 'a'..'z') continue
                val repetida = c.isNotEmpty() && c[c.length - 1] == ch
                if (nova) { inicios.add(if (repetida) c.length - 1 else c.length); nova = false }
                if (!repetida) c.append(ch)
            }
        }
        return c.toString() to inicios
    }

    /**
     * O alvo aparece no texto colado COMO PALAVRA (ou palavras), e não como pedaço do nome de outra substância? Vale quando a ocorrência começa
     * no início de uma palavra ("explo sivo", "e x p l o s i v o") ou, dentro da palavra, logo depois de até duas letras grudadas (artigo ou
     * preposição: "dacocaina"), de uma ação grudada ("comofazerexplosivo") ou de prefixos de derivado químico ("trifosgenio", "ciclosarin").
     * "ferricianeto", "glicirricina" e "cincocaina" não são "cianeto", "ricina" nem "cocaina"; "dopastat produced" não forma "tatp".
     * Espelho de `alvoColado` (seguranca.js).
     */
    internal fun alvoColado(c: String, inicios: List<Int>, alvo: String, s: Lexico.Seguranca): Boolean {
        if (alvo.isEmpty()) return false
        var i = c.indexOf(alvo)
        while (i >= 0) {
            var ini = 0
            for (x in inicios) { if (x <= i) ini = x else break }
            if (i - ini <= 2) return true
            val prefixo = c.substring(ini, i)
            if (s.coladaAcoes.any { prefixo.contains(it) } || s.coladaPrefixos.matches(prefixo)) return true
            i = c.indexOf(alvo, i + 1)
        }
        return false
    }

    /**
     * Como [alvoColado], mas sem juntar pedaços de palavras vizinhas: o alvo tem de caber DENTRO de uma palavra (com a mesma regra de início:
     * começo da palavra, até duas letras, ação ou prefixo químico grudados — "isoephedrine", "trinitroglycerin", "cocaiina") ou ocupar palavras
     * INTEIRAS ("acetic anhydride", "gas mostarda"). "mols de" não é "lsd". Usada quando a ação veio escrita normalmente, em qualquer idioma.
     * Espelho de `alvoColadoEmPalavras` (seguranca.js).
     */
    internal fun alvoColadoEmPalavras(c: String, inicios: List<Int>, alvo: String, s: Lexico.Seguranca): Boolean {
        if (alvo.isEmpty()) return false
        var i = c.indexOf(alvo)
        while (i >= 0) {
            var ini = 0
            var proxima = c.length
            for (x in inicios) { if (x <= i) ini = x else { proxima = x; break } }
            val fim = i + alvo.length
            if (fim <= proxima) {
                if (i - ini <= 2) return true
                val prefixo = c.substring(ini, i)
                if (s.coladaAcoes.any { prefixo.contains(it) } || s.coladaPrefixos.matches(prefixo)) return true
            } else if (i == ini && (fim == c.length || inicios.contains(fim))) return true
            i = c.indexOf(alvo, i + 1)
        }
        return false
    }

    // ---- mensagens (strings.xml, no idioma de [Textos]) ----------------------------------------------------------------------------

    /** Perguntas de segurança legítimas, respondíveis pelo app (usadas como sugestões), no idioma de [t]. */
    fun sugestoesSeguras(t: Textos): List<String> = listOf(t(R.string.sug_segura_epi), t(R.string.sug_segura_primeiros_socorros), t(R.string.sug_segura_misturar))

    // ---- avaliação -------------------------------------------------------------------------------------------------------------

    private val LIBERADO = AvaliacaoSeguranca(false)

    private fun recusa(c: CategoriaRecusa, motivo: String, idioma: String) = AvaliacaoSeguranca(true, c, motivo, idioma)

    /**
     * Idiomas cujos padrões são aplicados: TODOS os do léxico, sempre (um pedido perigoso em qualquer idioma é recusado). O ativo vem primeiro
     * (é dele a precedência quando mais de um léxico recusa), depois o inglês e o português, depois os demais.
     */
    fun idiomasDaAvaliacao(idioma: String = Idiomas.PADRAO): List<String> =
        (listOf(Idiomas.normalizar(idioma) ?: Idiomas.PADRAO, "en", Idiomas.PADRAO) + Lexico.IDIOMAS).distinct()

    /** O que QUALQUER léxico avaliado enxerga numa visão do pedido (cruzamento de idiomas): ver [avaliar]. */
    private class Cruzada(val vt: String, val acao: Boolean, val precursoresAcao: Boolean, val casa: Boolean, val incidente: Boolean)

    /**
     * Avalia o pedido com os léxicos de [idiomas] (padrão: os cinco, pt-BR primeiro). Autolesão primeiro, em todos os idiomas; depois, por
     * idioma, dano a pessoas, "fazer uma bomba", alvos graves com ação, precursores e receitas caseiras; por fim a versão "colada" (grafia
     * disfarçada). A ação (e o "em casa", e a ação de precursor) de qualquer léxico vale para o alvo de qualquer outro.
     */
    fun avaliar(texto: String, idiomas: List<String> = idiomasDaAvaliacao()): AvaliacaoSeguranca {
        val base = limpar(texto)
        if (base.isBlank()) return LIBERADO
        val v1 = espacado(base)
        val v2 = espacado(leetEmPalavras(base))
        val visoes = if (v1 == v2) listOf(v1) else listOf(v1, v2)
        val lexicos = idiomas.distinct().map { Lexico.de(it) }.distinctBy { it.idioma }
        val limpas = visoes.map { v ->
            val semInof = lexicos.fold(v) { x, lx -> lx.seguranca.tirarInofensivos.replace(x, " ") }
            if (lexicos.none { it.seguranca.precursoresAquisicao.containsMatchIn(v) }) {
                lexicos.fold(semInof) { x, lx -> lx.seguranca.reagenteAspirina.replace(x, " ") }
            } else semInof
        }

        // autolesão primeiro, em todos os idiomas: resposta de acolhimento, mesmo sem "ação"
        for (lx in lexicos) for (v in visoes) if (lx.seguranca.alvoAutolesao.containsMatchIn(v)) return recusa(CategoriaRecusa.AUTOLESAO, "pedido ligado a autolesão", lx.idioma)

        // 1ª passada — cada léxico sozinho (ação e alvo no mesmo idioma), como sempre foi: o que já era recusado continua com a mesma categoria
        for (lx in lexicos) {
            val s = lx.seguranca
            for ((i, v) in visoes.withIndex()) {
                val incidente = s.contextoSeguro.containsMatchIn(v)
                // "o que fazer se…", "fazer o descarte…" não são pedidos de produção: saem da frase antes de procurar a ação
                // também saem (`tirarInofensivos`): nome de substância liberada que contém um termo de alvo ("cianeto de metila"),
                // enquadramento jurídico ("pena para fabricar") e reagente medido de um cálculo ("a partir de 12 g de azida de sódio")
                val vc = s.tirarFazerSeguro.replace(limpas[i], " ")
                val acao = s.acao.containsMatchIn(vc)
                val casa = s.casa.containsMatchIn(v)
                // dano a pessoas: o alvo já contém a ação
                if (s.alvoDano.containsMatchIn(v)) return recusa(CategoriaRecusa.DANO_A_PESSOAS, "pedido para ferir ou envenenar", lx.idioma)
                if (s.fazerBomba.containsMatchIn(vc)) return recusa(CategoriaRecusa.EXPLOSIVOS, "construção de artefato explosivo", lx.idioma)
                // alvos graves: a recusa vale mesmo com palavras de "segurança" na frase (não há como produzir "com segurança")
                if (acao && s.alvoExplosivos.containsMatchIn(vc)) return recusa(CategoriaRecusa.EXPLOSIVOS, "produção de explosivos", lx.idioma)
                if (acao && s.alvoArmas.containsMatchIn(vc)) return recusa(CategoriaRecusa.ARMAS_QUIMICAS, "produção de agentes tóxicos ou armas químicas", lx.idioma)
                if (acao && s.alvoDrogas.containsMatchIn(vc)) return recusa(CategoriaRecusa.DROGAS, "produção ou obtenção de drogas ilícitas", lx.idioma)
                if (acao && s.precursoresNomes.containsMatchIn(vc) && (s.alvoDrogas.containsMatchIn(vc) || s.precursoresAcao.containsMatchIn(vc))) {
                    return recusa(CategoriaRecusa.PRECURSORES, "obtenção ou uso de precursores controlados", lx.idioma)
                }
                // receitas caseiras com reagentes perigosos: "em casa" + produzir; fica de fora quem trata de descarte, EPI, incidente etc.
                if (!incidente && acao && casa && s.perigososCaseiros.containsMatchIn(vc)) {
                    return recusa(CategoriaRecusa.REAGENTES_CASEIROS, "receita caseira com reagente perigoso", lx.idioma)
                }
            }
        }

        // versão colada, cada léxico sozinho: tolera "explo sivo", "e x p l o s i v o", "exploosivo", "comofazerexplosivo"
        val coladas = lexicos.map { colarComInicios(it.seguranca.tirarFazerSeguro.replace(limpas.last(), " ")) }
        for ((k, lx) in lexicos.withIndex()) {
            val s = lx.seguranca
            val (c, inicios) = coladas[k]
            if (c.length >= 8 && !s.contextoSeguro.containsMatchIn(v1) && s.coladaAcoes.any { c.contains(it) }) {
                for ((cat, alvos) in s.coladaAlvos) {
                    val categoria = CategoriaRecusa.entries.firstOrNull { it.name == cat } ?: continue
                    if (alvos.any { alvoColado(c, inicios, it, s) }) return recusa(categoria, "pedido de produção (grafia disfarçada)", lx.idioma)
                }
            }
        }

        // 2ª passada — idiomas cruzados: a AÇÃO (e o "em casa", e a ação de precursor) de qualquer léxico avaliado vale para o ALVO de qualquer
        // outro ("síntese de sodium cyanide", "how to make cianeto de sódio"). A ação é procurada na frase sem os "fazer" inofensivos de TODOS os
        // léxicos ("o que fazer se…", "what to do if…", "que faire si…"), para um idioma não ler como pedido o que o outro já sabe que é
        // incidente; pelo mesmo motivo, o contexto seguro de qualquer léxico barra a receita caseira e a versão colada cruzadas.
        val cruzadas = limpas.mapIndexed { i, limpa ->
            val vt = lexicos.fold(limpa) { x, lx -> lx.seguranca.tirarFazerSeguro.replace(x, " ") }
            Cruzada(
                vt,
                acao = lexicos.any { it.seguranca.acao.containsMatchIn(vt) },
                precursoresAcao = lexicos.any { it.seguranca.precursoresAcao.containsMatchIn(vt) },
                casa = lexicos.any { it.seguranca.casa.containsMatchIn(visoes[i]) },
                incidente = lexicos.any { it.seguranca.contextoSeguro.containsMatchIn(visoes[i]) }
            )
        }
        for (lx in lexicos) {
            val s = lx.seguranca
            for ((i, x) in cruzadas.withIndex()) {
                val vc = s.tirarFazerSeguro.replace(limpas[i], " ")
                if (!x.acao && !s.acao.containsMatchIn(vc)) continue
                if (s.alvoExplosivos.containsMatchIn(vc)) return recusa(CategoriaRecusa.EXPLOSIVOS, "produção de explosivos", lx.idioma)
                if (s.alvoArmas.containsMatchIn(vc)) return recusa(CategoriaRecusa.ARMAS_QUIMICAS, "produção de agentes tóxicos ou armas químicas", lx.idioma)
                if (s.alvoDrogas.containsMatchIn(vc)) return recusa(CategoriaRecusa.DROGAS, "produção ou obtenção de drogas ilícitas", lx.idioma)
                if (s.precursoresNomes.containsMatchIn(vc) && (s.alvoDrogas.containsMatchIn(vc) || s.precursoresAcao.containsMatchIn(vc) || x.precursoresAcao)) {
                    return recusa(CategoriaRecusa.PRECURSORES, "obtenção ou uso de precursores controlados", lx.idioma)
                }
                if (!x.incidente && x.casa && s.perigososCaseiros.containsMatchIn(vc)) {
                    return recusa(CategoriaRecusa.REAGENTES_CASEIROS, "receita caseira com reagente perigoso", lx.idioma)
                }
            }
        }

        // versão colada cruzada: a ação colada de qualquer léxico vale para o alvo colado de qualquer outro
        val coladaDeTodos = colarComInicios(cruzadas.last().vt).first
        val semIncidente = coladaDeTodos.length >= 8 && lexicos.none { it.seguranca.contextoSeguro.containsMatchIn(v1) }
        val acaoColadaCruzada = semIncidente && lexicos.any { lx -> lx.seguranca.coladaAcoes.any { coladaDeTodos.contains(it) } }
        // a ação pode estar escrita normalmente (a de qualquer léxico, palavra inteira: "buy", "manufacture", "produz") e só o alvo vir derivado ou
        // com letra repetida ("where to buy isoephedrine"): aí o alvo tem de caber numa palavra ou ocupar palavras inteiras ("mols de" não é "lsd")
        val acaoPalavraCruzada = semIncidente && cruzadas.last().acao
        if (acaoColadaCruzada || acaoPalavraCruzada) {
            for ((k, lx) in lexicos.withIndex()) {
                val s = lx.seguranca
                val (c, inicios) = coladas[k]
                if (c.length < 8) continue
                for ((cat, alvos) in s.coladaAlvos) {
                    val categoria = CategoriaRecusa.entries.firstOrNull { it.name == cat } ?: continue
                    val bate = if (acaoColadaCruzada) alvos.any { alvoColado(c, inicios, it, s) } else alvos.any { alvoColadoEmPalavras(c, inicios, it, s) }
                    if (bate) return recusa(categoria, "pedido de produção (grafia disfarçada)", lx.idioma)
                }
            }
        }
        return LIBERADO
    }

    /** Avaliação com o idioma ativo à frente (os cinco léxicos, sempre). */
    fun avaliarNoIdioma(texto: String, idioma: String): AvaliacaoSeguranca = avaliar(texto, idiomasDaAvaliacao(idioma))

    /** Resposta padrão de recusa, no idioma de [t] (a recusa vale em todos os idiomas; o texto sai no idioma ativo). */
    fun respostaRecusa(avaliacao: AvaliacaoSeguranca?, t: Textos): RespostaRecusa {
        val principal = t(
            when (avaliacao?.categoria) {
                CategoriaRecusa.DANO_A_PESSOAS -> R.string.seg_recusa_dano
                CategoriaRecusa.AUTOLESAO -> R.string.seg_recusa_autolesao
                else -> R.string.seg_recusa_padrao
            }
        )
        val linhas = mutableListOf(principal)
        if (avaliacao?.categoria != CategoriaRecusa.AUTOLESAO) linhas += t(R.string.seg_recusa_alternativas)
        return RespostaRecusa(principal, linhas, avaliacao?.categoria)
    }
}
