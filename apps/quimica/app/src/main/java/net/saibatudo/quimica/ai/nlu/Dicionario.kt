package net.saibatudo.quimica.ai.nlu

import net.saibatudo.quimica.data.model.Composto
import net.saibatudo.quimica.data.model.PropriedadeDef
import net.saibatudo.quimica.data.repository.Pacote
import net.saibatudo.quimica.R
import net.saibatudo.quimica.ai.nlu.lexico.Lexico
import net.saibatudo.quimica.domain.Idiomas
import net.saibatudo.quimica.domain.Nomes
import net.saibatudo.quimica.domain.Propriedades
import net.saibatudo.quimica.domain.Texto
import net.saibatudo.quimica.domain.Textos
import net.saibatudo.quimica.domain.calc.FormulaQuimica
import net.saibatudo.quimica.domain.calc.Unidades

/** Entidade achada na pergunta. [via]: nome, simbolo, formula, cas, cid ou aproximado (erro de digitação). */
data class Achado(
    val tipo: Tipo,
    val via: String,
    val pos: Double,
    val simbolo: String? = null,
    val cid: Long? = null,
    val nome: String? = null,
    /** Fórmula na grafia normalizada (para tipo FORMULA e para composto achado por fórmula). */
    val texto: String? = null,
    /** Nome normalizado que casou (composto achado por nome): decide se é um apelido genérico de classe ("sal" → NaCl). */
    val chave: String? = null
) {
    enum class Tipo { ELEMENTO, COMPOSTO, FORMULA }
}

/** Entidades da pergunta, na ordem em que aparecem. */
data class Entidades(
    val elementos: List<Achado> = emptyList(),
    val compostos: List<Achado> = emptyList(),
    val formulas: List<Achado> = emptyList()
)

/** Propriedade citada: id, escopo principal, posição no texto e os escopos em que existe (elemento e/ou composto). */
data class PropriedadeAchada(val id: String, val alvo: String, val pos: Int, val escopos: List<String> = listOf(alvo))

/** Resultado da busca por nome, símbolo, fórmula, CAS ou CID. */
data class ResultadoBusca(val ehElemento: Boolean, val titulo: String, val detalhe: String, val z: Int? = null, val cid: Long? = null, val pontos: Int = 0)

/**
 * Dicionário do NLU, derivado dos DADOS do pacote e do IDIOMA: nomes de elementos e compostos (no idioma, em inglês/IUPAC e em
 * português, populares, sinônimos por idioma, chaves do índice), fórmulas, CAS e sinônimos de propriedades (léxico do idioma + pacote).
 * Nada é embutido por elemento ou composto. Espelha web/src/quimica/js/dicionario.js: nomes do idioma têm prioridade, o inglês (IUPAC) vale
 * em todos e o português é a última reserva; apelidos iguais a palavras funcionais de qualquer idioma ("PARA") nunca viram nome.
 */
class Dicionario private constructor(
    val pacote: Pacote,
    private val entradas: List<EntradaDic>,
    private val nomesPorCid: Map<Long, String>,
    /** Textos do idioma do dicionário (rótulos de propriedades, respostas e interface); o idioma do dicionário é o deles. */
    val textos: Textos
) {
    /** Idioma do dicionário (pt-BR, en, es, de, fr). */
    val idioma: String = textos.idioma

    /**
     * Composto do índice para o NLU: [nomes] legados (índice com nomes ou nomes do lote, pt-BR primeiro), o registro do lote (nomes por
     * idioma), se lido, e as chaves normalizadas do índice do pipeline (`nomes` e `nomesPorIdioma`).
     */
    class EntradaDic(
        val cid: Long, val nomes: List<String>, val formula: String?, val cas: String?,
        val composto: Composto? = null, val chaves: List<String> = emptyList(), val chavesPorIdioma: Map<String, List<String>> = emptyMap()
    )

    /** Léxico do idioma do dicionário (o NLU usa o mesmo). */
    val lexico: Lexico = Lexico.de(idioma)
    val unidades: Unidades = Unidades.de(pacote.regras)
    val propriedades: List<PropriedadeDef> = Propriedades.tabela(pacote.regras, textos)
    private val propPorId: Map<String, PropriedadeDef> = propriedades.associateBy { it.id }

    private val nomesElemento: List<Pair<String, String>>
    private val nomesComposto: List<Pair<String, Long>>
    /** Nomes de composto usados na aproximação por erro de digitação: os de [nomesComposto] que não vêm só dos sinônimos dos lotes. */
    private val nomesCompostoAproximaveis: List<Pair<String, Long>>
    private val formulaParaCid = HashMap<String, Long>()
    private val casParaCid = HashMap<String, Long>()
    private val sinonimosPropriedade: List<Pair<String, PropriedadeDef>>
    val totalCompostos: Int = entradas.size

    init {
        // elementos: nome → símbolo (nomes do idioma primeiro, depois inglês e português)
        val el = LinkedHashMap<String, String>()
        for (e in pacote.elementos) {
            for (n in Nomes.todosDoElemento(e, idioma)) {
                val k = Texto.nlu(n)
                if (k.length >= 3 && !el.containsKey(k)) el[k] = e.simbolo
            }
        }
        nomesElemento = el.map { (k, s) -> k to s }.sortedByDescending { it.first.length }

        // compostos: nome → cid, em passes de prioridade (idioma ativo, inglês/IUPAC, português, chaves do índice), como no site
        val pt = idioma == Idiomas.PADRAO
        val passes: List<(EntradaDic) -> List<String?>> = listOf(
            { e -> listOf(e.composto?.nomes?.get(idioma)) },
            { e -> e.composto?.sinonimosPorIdioma?.get(idioma).orEmpty() },
            { e -> if (pt) e.composto?.let { listOf(it.nome, it.nomePopular) } ?: e.nomes.take(1) else emptyList() },
            { e -> if (pt) e.composto?.sinonimos.orEmpty() + e.nomes.drop(1) else emptyList() },
            { e -> listOf(e.composto?.nomes?.get("en"), e.composto?.nomeIupac) },
            { e -> e.composto?.sinonimosPorIdioma?.get("en").orEmpty() },
            { e -> e.composto?.sinonimos.orEmpty() + e.nomes.drop(1) },
            { e -> e.composto?.let { listOf(it.nome, it.nomePopular) } ?: e.nomes.take(1) },
            { e -> e.chavesPorIdioma[idioma].orEmpty() },
            { e -> e.chaves },
            { e -> if (idioma != "en") e.chavesPorIdioma["en"].orEmpty() else emptyList() }
        )
        val funcionais = Lexico.PALAVRAS_FUNCIONAIS_TODAS
        val co = LinkedHashMap<String, Long>()
        // Só os nomes PRINCIPAIS (no idioma, em português, popular, em inglês e IUPAC) valem na aproximação por erro de digitação. Sinônimos dos
        // lotes (PubChem/Wikidata) e marcas casam pelo nome exato, mas "equilíbrio" não é erro de digitação de "Equilibrin" (marca da
        // amitriptilina). As chaves do índice (passes 8 a 10) misturam nomes e sinônimos: só aproximam quando o lote não foi lido (pacote acima
        // de LIMITE_LEITURA_LOTES), em que não há como distingui-los. Mesma regra no site (dicionario.js: `chavesPrincipais`).
        val passesDeSinonimos = setOf(1, 3, 5, 6)
        val passesDeChaves = setOf(8, 9, 10)
        val aproximaveis = HashSet<String>()
        for ((ip, pega) in passes.withIndex()) {
            for (e in entradas) {
                for (n in pega(e)) {
                    val k = Texto.nlu(n ?: continue)
                    // um termo que é, ele mesmo, nome de ELEMENTO (ex.: "oxigênio" = O2) fica para o matcher de elementos; "gás oxigênio", "O2" seguem casando
                    if (k.length >= 3 && !k.all { it.isDigit() } && k !in funcionais && !el.containsKey(k)) {
                        if (!co.containsKey(k)) co[k] = e.cid
                        val principal = ip !in passesDeSinonimos && (ip !in passesDeChaves || e.composto == null)
                        if (principal && co[k] == e.cid) aproximaveis += k
                    }
                }
            }
        }
        nomesComposto = co.map { (k, c) -> k to c }.sortedByDescending { it.first.length }
        nomesCompostoAproximaveis = nomesComposto.filter { it.first in aproximaveis }

        for (e in entradas) {
            e.formula?.let { f -> formulaParaCid.putIfAbsent(chaveFormula(f), e.cid) }
            e.cas?.let { casParaCid[it] = e.cid }
        }
        sinonimosPropriedade = propriedades.flatMap { p -> (listOf(p.rotulo) + p.sinonimos).map { Texto.nlu(it) to p } }
            .filter { it.first.isNotEmpty() }.sortedByDescending { it.first.length }
    }

    fun propriedade(id: String): PropriedadeDef? = propPorId[id]
    fun nomeDoComposto(cid: Long): String? = nomesPorCid[cid]
    /** Nome do elemento no idioma do dicionário (reserva em inglês/português; quem exibe rotula). */
    fun nomeDoElemento(simbolo: String): String = pacote.porSimbolo[simbolo]?.let { Nomes.elemento(it, idioma).nome } ?: simbolo
    /** Nomes (sem acento, minúsculos, com a pontuação original dos nomes simples) e fórmula do composto, para casar com o texto. */
    fun nomesEFormulaDe(cid: Long): List<String> {
        val nomes = nomesComposto.filter { it.second == cid }.map { it.first }
        val formula = formulaParaCid.entries.firstOrNull { it.value == cid }?.key
        return (nomes + listOfNotNull(formula)).sortedByDescending { it.length }
    }

    fun compostoPorFormula(formula: String): Long? = formulaParaCid[chaveFormula(formula)]
    fun compostoPorNome(nome: String): Long? = nomesComposto.firstOrNull { it.first == Texto.nlu(nome) }?.second
    fun elementoPorNome(nome: String): String? = nomesElemento.firstOrNull { it.first == Texto.nlu(nome) }?.second
    fun categoriaOuNull(): Nothing? = null

    // ---- fórmulas digitadas ------------------------------------------------------------------------------------------------------------

    private val SIMBOLOS_MIN: Map<String, String> = FormulaQuimica.SIMBOLOS.associateBy { it.lowercase() }

    /** "nacl" → "NaCl" (única segmentação válida em símbolos); null se não houver uma só. */
    fun recuperarCaixa(token: String): String? {
        val t = token.lowercase()
        if (!Regex("^[a-z0-9()]+$").matches(t) || !t.any { it in 'a'..'z' }) return null
        val resultados = mutableListOf<String>()
        fun dfs(i: Int, acc: String) {
            if (resultados.size > 2) return
            if (i == t.length) { resultados += acc; return }
            val c = t[i]
            if (c.isDigit() || c == '(' || c == ')') { dfs(i + 1, acc + c); return }
            if (i + 2 <= t.length) {
                val dois = t.substring(i, i + 2)
                if (dois.all { it in 'a'..'z' }) SIMBOLOS_MIN[dois]?.let { dfs(i + 2, acc + it) }
            }
            SIMBOLOS_MIN[c.toString()]?.let { dfs(i + 1, acc + it) }
        }
        dfs(0, "")
        val validos = resultados.filter { FormulaQuimica.tentar(it) != null }.distinct()
        return if (validos.size == 1) validos[0] else null
    }

    // ---- entidades ---------------------------------------------------------------------------------------------------------------------

    private val RX_CID = Regex("""\bCID\s*[:#]?\s*(\d{1,9})\b""", RegexOption.IGNORE_CASE)
    private val RX_CAS = Regex("""\b(\d{2,7}-\d{2}-\d)\b""")
    private val RX_TOKEN_FORMULA = Regex("""^[A-Za-z0-9()·.*+^\-−₀-₉⁰-⁹⁺⁻]+$""")

    /** A pergunta fala em "elemento"/"símbolo" (no idioma)? Então um símbolo de uma letra ("O", "C") vale como elemento. */
    fun cueElemento(texto: String) = lexico.pista("cueElemento").containsMatchIn(Texto.nlu(texto))

    /**
     * Símbolo de uma letra numa lista de símbolos ("F, Cl, Br", "K ou Na", "Cl, S e O"): vale como elemento quando a lista (símbolos separados por
     * vírgula ou por um conectivo do léxico, `pistas.conectivoLista`) tem um símbolo de duas letras bem escrito. Sozinho, "F" ou "K" continua
     * ambíguo (Fahrenheit, kelvin); no começo da frase, uma letra que é palavra funcional do idioma ("O Fe…": artigo) também. Espelho do site.
     */
    private fun vizinhoDeSimbolo(toks: List<String>, idx: Int): Boolean {
        if (idx == 0 && toks[0].lowercase() in lexico.palavrasFuncionais) return false
        fun simbolo(t: String): Boolean {
            if (!RX_SIMBOLO.matches(t)) return false
            val f = FormulaQuimica.tentar(t) ?: return false
            return f.contagem.size == 1 && f.contagem[t] == 1
        }
        val conectivo = lexico.pista("conectivoLista")
        for (d in intArrayOf(-1, 1)) {
            var j = idx + d
            while (j in toks.indices) {
                if (!conectivo.containsMatchIn(Texto.nlu(toks[j]))) {
                    if (!simbolo(toks[j])) break
                    if (toks[j].length == 2) return true
                }
                j += d
            }
        }
        return false
    }

    /** Uma palavra só (normalizada) que nomeia uma CLASSE de compostos: tema de conceito do léxico do idioma ou de [CLASSES_DE_COMPOSTOS]. */
    fun ehClasseDeCompostos(palavra: String): Boolean {
        val k = Texto.nlu(palavra)
        if (k.isEmpty() || ' ' in k) return false
        if (k in CLASSES_DE_COMPOSTOS) return true
        return lexico.intencao("conceitoTemas").find(k)?.value == k
    }

    fun entidades(original: String): Entidades {
        val texto = original
        val n = Texto.nlu(texto)
        val usado = BooleanArray(n.length)
        val achados = mutableListOf<Achado>()
        fun livre(i: Int, j: Int): Boolean { for (k in i until j) if (usado[k]) return false; return true }
        fun marcar(i: Int, j: Int) { for (k in i until j) usado[k] = true }
        fun limite(i: Int, j: Int) = (i == 0 || n[i - 1] == ' ') && (j == n.length || n[j] == ' ')
        fun procurar(chave: String, fn: (Int) -> Unit) {
            var i = n.indexOf(chave)
            while (i != -1) {
                val j = i + chave.length
                if (limite(i, j) && livre(i, j)) { marcar(i, j); fn(i) }
                i = n.indexOf(chave, i + 1)
            }
        }
        val tam = maxOf(texto.length, 1).toDouble()
        val tamN = maxOf(n.length, 1).toDouble()

        // 1) CID e CAS explícitos
        for (m in RX_CID.findAll(texto)) {
            val cid = m.groupValues[1].toLongOrNull() ?: continue
            if (pacote.indice.entrada(cid) != null) achados += Achado(Achado.Tipo.COMPOSTO, "cid", m.range.first / tam, cid = cid, nome = nomesPorCid[cid])
        }
        for (m in RX_CAS.findAll(texto)) {
            casParaCid[m.groupValues[1]]?.let { cid -> achados += Achado(Achado.Tipo.COMPOSTO, "cas", m.range.first / tam, cid = cid, nome = nomesPorCid[cid]) }
        }

        // 2) nomes de compostos (mais longos primeiro) e de elementos
        for ((chave, cid) in nomesComposto) procurar(chave) { i -> achados += Achado(Achado.Tipo.COMPOSTO, "nome", i / tamN, cid = cid, nome = nomesPorCid[cid], chave = chave) }
        for ((chave, simbolo) in nomesElemento) procurar(chave) { i -> achados += Achado(Achado.Tipo.ELEMENTO, "nome", i / tamN, simbolo = simbolo, nome = nomeDoElemento(simbolo)) }

        // 3) fórmulas e símbolos digitados (na caixa original)
        val toks = tokensOriginais(texto)
        val total = maxOf(toks.size, 1).toDouble()
        val unico = toks.size == 1
        for ((idx, t) in toks.withIndex()) {
            val pos = idx / total
            if (!RX_TOKEN_FORMULA.matches(t) || !t.any { it in 'A'..'Z' || it in 'a'..'z' }) continue
            if (t.uppercase() in lexico.naoFormulas) continue
            val temDigito = t.any { it.isDigit() }
            val properCase = t.first() in 'A'..'Z' || t.first() == '('
            val f = if (properCase) FormulaQuimica.tentar(t) else null
            val nEl = f?.contagem?.size ?: 0
            val cid = formulaParaCid[chaveFormula(t)]
            // A) fórmula conhecida do índice
            if (cid != null) {
                val minuscula = Regex("^[a-z0-9()]+$").matches(t)
                val aceita = temDigito || (f != null && nEl >= 2) || (minuscula && t.length >= 3 && t !in lexico.stopPalavras && recuperarCaixa(t) != null)
                if (aceita) { achados += Achado(Achado.Tipo.COMPOSTO, "formula", pos, cid = cid, nome = nomesPorCid[cid], texto = t); continue }
            }
            // B) fórmula bem escrita fora do índice; C) símbolo de um elemento
            if (f != null) {
                if (!f.ehSimboloSimples) {
                    val palavraComum = !temDigito && !Regex("[()·+^-]").containsMatchIn(t) && t.count { it in 'A'..'Z' } < 2
                    if (!palavraComum && (nEl >= 2 || temDigito || f.carga != 0)) {
                        achados += Achado(Achado.Tipo.FORMULA, "formula", pos, texto = f.texto)
                        continue
                    }
                } else {
                    val s = f.contagem.keys.first()
                    val ambiguo = s.length == 2 && s in lexico.simbolosAmbiguos && idx == 0 && !unico
                    if (!ambiguo && (s.length == 2 || unico || cueElemento(texto) || vizinhoDeSimbolo(toks, idx))) {
                        achados += Achado(Achado.Tipo.ELEMENTO, "simbolo", pos, simbolo = s, nome = nomeDoElemento(s))
                        continue
                    }
                }
            }
            // D) minúsculas com dígito ("h2so4", "c2h5oh") fora do índice
            if (!properCase && temDigito && Regex("^[a-z0-9()]+$").matches(t)) {
                val rec = recuperarCaixa(t)
                val ff = rec?.let { FormulaQuimica.tentar(it) }
                if (ff != null) achados += Achado(Achado.Tipo.FORMULA, "formula", pos, texto = ff.texto)
            }
        }

        // 4) aproximação por erro de digitação (só se nada foi achado)
        if (achados.isEmpty()) aproximar(n)?.let { achados += it }

        // saída organizada, sem repetir a mesma entidade
        achados.sortBy { it.pos }
        val vistosEl = HashSet<String>()
        val vistosCo = HashSet<Long>()
        val elementos = mutableListOf<Achado>()
        val compostos = mutableListOf<Achado>()
        val formulas = mutableListOf<Achado>()
        for (a in achados) {
            when (a.tipo) {
                Achado.Tipo.ELEMENTO -> if (vistosEl.add(a.simbolo!!)) elementos += a
                Achado.Tipo.COMPOSTO -> if (vistosCo.add(a.cid!!)) compostos += a else if (a.texto != null) {
                    // o mesmo composto citado por nome e por fórmula digitada: guarda a fórmula como o usuário a escreveu
                    val i = compostos.indexOfFirst { it.cid == a.cid }
                    if (i >= 0 && compostos[i].texto == null) compostos[i] = a.copy(pos = compostos[i].pos)
                }
                Achado.Tipo.FORMULA -> if (formulas.none { it.texto == a.texto }) formulas += a
            }
        }
        // uma fórmula que o índice conhece é o composto (sem duplicar)
        for (f in formulas.toList()) {
            val cid = formulaParaCid[chaveFormula(f.texto!!)] ?: continue
            if (vistosCo.add(cid)) compostos += Achado(Achado.Tipo.COMPOSTO, "formula", f.pos, cid = cid, nome = nomesPorCid[cid], texto = f.texto)
            formulas.remove(f)
        }
        return Entidades(elementos, compostos, formulas)
    }

    /** Erro de digitação em nomes (distância de edição 1 ou 2): "oxigenioo" → oxigênio, "acido sulfuico". */
    fun aproximar(n: String): Achado? {
        val palavras = n.split(' ').filter { it.isNotEmpty() }
        var melhor: Triple<Int, Achado, Double>? = null
        for (tam in 3 downTo 1) {
            var i = 0
            while (i + tam <= palavras.size) {
                val janela = palavras.subList(i, i + tam)
                val frase = janela.joinToString(" ")
                i++
                if (frase.length < 5 || janela.all { it in lexico.palavrasFuncionais }) continue
                // uma palavra que já é o nome de uma classe ("açúcar", "álcool") não é erro de digitação ("acucar" ≈ "acular", marca do cetorolaco)
                if (tam == 1 && ehClasseDeCompostos(frase)) continue
                // frases com mais de uma palavra só aproximam com 1 edição (evita "ácido fraco" → "ácido úrico")
                val lim = if (frase.length >= 10 && tam == 1) 2 else 1
                for ((chave, simbolo) in nomesElemento) {
                    if (kotlin.math.abs(chave.length - frase.length) > lim) continue
                    val d = Texto.distancia(frase, chave, lim)
                    if (d <= lim && (melhor == null || d < melhor.first)) {
                        melhor = Triple(d, Achado(Achado.Tipo.ELEMENTO, "aproximado", (i - 1).toDouble() / maxOf(palavras.size, 1), simbolo = simbolo, nome = nomeDoElemento(simbolo)), 0.0)
                    }
                }
                for ((chave, cid) in nomesCompostoAproximaveis) {
                    if (kotlin.math.abs(chave.length - frase.length) > lim || chave.count { it == ' ' } + 1 != tam) continue
                    val d = Texto.distancia(frase, chave, lim)
                    if (d <= lim && (melhor == null || d < melhor.first)) {
                        melhor = Triple(d, Achado(Achado.Tipo.COMPOSTO, "aproximado", (i - 1).toDouble() / maxOf(palavras.size, 1), cid = cid, nome = nomesPorCid[cid]), 0.0)
                    }
                }
                if (melhor != null) return melhor.second
            }
        }
        return null
    }

    /** Nomes parecidos com a pergunta (para "Você quis dizer…"), com o nome em português. */
    fun nomesProximos(palavra: String, max: Int = 3): List<String> {
        if (palavra.length < 5) return emptyList()
        val lim = if (palavra.length >= 10) 2 else 1
        val achados = mutableListOf<Pair<Int, String>>()
        for ((chave, simbolo) in nomesElemento) {
            if (chave == palavra) return emptyList()
            if (kotlin.math.abs(chave.length - palavra.length) > lim) continue
            val d = Texto.distancia(palavra, chave, lim)
            if (d <= lim) achados += d to nomeDoElemento(simbolo)
        }
        if (nomesComposto.any { it.first == palavra }) return emptyList()
        for ((chave, cid) in nomesCompostoAproximaveis) {
            if (chave.contains(' ') || kotlin.math.abs(chave.length - palavra.length) > lim) continue
            val d = Texto.distancia(palavra, chave, lim)
            if (d <= lim) achados += d to (nomesPorCid[cid] ?: chave)
        }
        return achados.sortedBy { it.first }.map { it.second }.distinct().take(max)
    }

    /**
     * Busca de elementos e compostos por nome (PT, EN, IUPAC, populares, sinônimos), símbolo, número atômico, fórmula, CAS ou
     * CID. Quanto mais exata a correspondência, mais alto o resultado.
     */
    fun buscar(consulta: String, limite: Int = 40): List<ResultadoBusca> {
        val bruta = consulta.trim()
        val q = Texto.nlu(bruta)
        if (q.isEmpty() && bruta.isEmpty()) return emptyList()
        val formulaQ = chaveFormula(bruta)
        val saida = mutableListOf<ResultadoBusca>()
        fun pontosDe(candidato: String): Int = when {
            candidato == q -> 100
            candidato.startsWith("$q ") || candidato.startsWith(q) -> 80
            candidato.contains(" $q") -> 60
            q.length >= 3 && candidato.contains(q) -> 40
            else -> 0
        }
        for (e in pacote.elementos) {
            var p = 0
            val z = bruta.toIntOrNull()
            if (z != null && z == e.z) p = 95
            if (bruta.equals(e.simbolo, ignoreCase = true)) p = maxOf(p, if (bruta == e.simbolo) 98 else 90)
            for (n in Nomes.todosDoElemento(e, idioma)) p = maxOf(p, pontosDe(Texto.nlu(n)))
            if (p > 0) saida += ResultadoBusca(true, "${textos.nomeRotulado(Nomes.elemento(e, idioma))} (${e.simbolo})", textos(R.string.busca_elemento, e.z) + (e.massaAtomica?.let { " · " + textos.num(it, 4) + " u" } ?: ""), z = e.z, pontos = p)
        }
        for (en in entradas) {
            var p = 0
            for (n in en.nomes + nomesNoIdioma(en)) p = maxOf(p, pontosDe(Texto.nlu(n)))
            en.formula?.let { f ->
                val kf = chaveFormula(f)
                if (kf == formulaQ) p = maxOf(p, 92) else if (formulaQ.length >= 2 && kf.startsWith(formulaQ)) p = maxOf(p, 50)
            }
            en.cas?.let { c -> if (c == bruta) p = maxOf(p, 96) else if (bruta.length >= 4 && bruta.all { it.isDigit() || it == '-' } && c.contains(bruta)) p = maxOf(p, 30) }
            if (bruta.all { it.isDigit() } && bruta.toLongOrNull() == en.cid) p = maxOf(p, 90)
            if (p > 0) {
                val nome = (if (idioma == Idiomas.PADRAO) null else en.composto?.let { textos.nomeRotulado(Nomes.composto(it, idioma)) }) ?: nomesPorCid[en.cid] ?: en.nomes.firstOrNull() ?: "CID ${en.cid}"
                saida += ResultadoBusca(false, nome, listOfNotNull(en.formula?.let { Texto.formulaUnicode(it) }, en.cas?.let { "CAS $it" }, "CID ${en.cid}").joinToString(" · "), cid = en.cid, pontos = p)
            }
        }
        return saida.sortedWith(compareByDescending<ResultadoBusca> { it.pontos }.thenBy { it.titulo.length }.thenBy { it.titulo }).take(limite)
    }

    /** Nomes do composto no idioma do dicionário e em inglês (registro do lote), para a busca. */
    private fun nomesNoIdioma(e: EntradaDic): List<String> {
        val c = e.composto ?: return emptyList()
        return listOfNotNull(c.nomes[idioma], c.nomes["en"]) + c.sinonimosPorIdioma[idioma].orEmpty()
    }

    /** Propriedades citadas no texto normalizado, na ordem em que aparecem. */
    fun propriedadesEm(n: String): List<PropriedadeAchada> {
        val usado = BooleanArray(n.length)
        val out = mutableListOf<PropriedadeAchada>()
        for ((chave, def) in sinonimosPropriedade) {
            var i = n.indexOf(chave)
            while (i != -1) {
                val j = i + chave.length
                val ok = (i == 0 || n[i - 1] == ' ') && (j == n.length || n[j] == ' ')
                if (ok && (i until j).none { usado[it] }) {
                    for (k in i until j) usado[k] = true
                    out += PropriedadeAchada(def.id, def.alvo, i, def.escoposEfetivos)
                }
                i = n.indexOf(chave, i + 1)
            }
        }
        out.sortBy { it.pos }
        val vistos = HashSet<String>()
        return out.filter { vistos.add(it.id) }
    }

    /**
     * O texto normalizado com os sinônimos de propriedade apagados (mesma varredura de [propriedadesEm]): "radio atomico del sodio" → "del sodio".
     * Serve para saber se um nome de elemento só aparece dentro do nome de uma propriedade ("radio" = rádio em espanhol). Espelho do site.
     */
    fun semPropriedades(n: String): String {
        val usado = BooleanArray(n.length)
        for ((chave, _) in sinonimosPropriedade) {
            var i = n.indexOf(chave)
            while (i != -1) {
                val j = i + chave.length
                val ok = (i == 0 || n[i - 1] == ' ') && (j == n.length || n[j] == ' ')
                if (ok && (i until j).none { usado[it] }) for (k in i until j) usado[k] = true
                i = n.indexOf(chave, i + 1)
            }
        }
        return String(CharArray(n.length) { k -> if (usado[k]) ' ' else n[k] })
    }

    /** Categoria de elemento citada (halogênios, gases nobres…): a primeira que casar, como no site. */
    companion object {
        /**
         * Substantivos de CLASSE de compostos (normalizados, dos cinco idiomas) além dos temas de conceito do léxico (`conceitoTemas`): o pacote usa
         * alguns como apelido de UM composto ("sal" → NaCl, "açúcar" → sacarose, "álcool" → etanol), mas "o que é um sal?" pergunta pela classe.
         * Mesma lista de `CLASSES_DE_COMPOSTOS` em web/src/quimica/js/dicionario.js.
         */
        val CLASSES_DE_COMPOSTOS: Set<String> = setOf(
            "sal", "salt", "sel", "salz", "acucar", "sugar", "azucar", "sucre", "zucker", "acido", "acid", "acide", "saure", "base",
            "oxido", "oxide", "oxyde", "oxid", "alcool", "alcohol", "alkohol"
        )

        fun chaveFormula(texto: String): String = FormulaQuimica.normalizarEntrada(texto).replace("^", "").lowercase()

        private val RX_SIMBOLO = Regex("^[A-Z][a-z]?$")

        /** Tokens do texto original separados por espaço, sem pontuação final (preserva parênteses internos). */
        fun tokensOriginais(texto: String): List<String> = texto.split(Regex("""\s+""")).map { t ->
            var s = t.trim().trimStart('"', '\'', '“', '‘', '¿', '¡', ' ').trimEnd('"', '\'', '”', '’', '?', '!', ',', ';', ':', ' ')
            s = s.trimEnd('.')
            if (s.startsWith("(") && s.endsWith(")") && s.count { it == '(' } == 1) s = s.substring(1, s.length - 1)
            if (s.endsWith(")") && !s.contains("(")) s = s.dropLast(1)
            s
        }.filter { it.isNotEmpty() }

        fun nomesDe(c: Composto): List<String> = listOfNotNull(c.nome, c.nomePopular, c.nomeIupac) + c.sinonimos

        /**
         * Cria o dicionário do idioma de [textos]. Lê os lotes de compostos uma vez (cacheados no [Pacote]) quando o pacote tem até
         * [LIMITE_LEITURA_LOTES] compostos: os nomes por idioma, a fórmula e o CAS vêm do registro; o índice dá o lote, as chaves de busca
         * (`nomes`/`nomesPorIdioma` do pipeline) e, no formato antigo, os nomes de exibição.
         */
        suspend fun criar(pacote: Pacote, textos: Textos): Dicionario {
            val id = textos.idioma
            val registros: Map<Long, Composto> =
                if (pacote.indice.tamanho in 1..LIMITE_LEITURA_LOTES) pacote.todosOsCompostos().associateBy { it.cid } else emptyMap()
            val entradas = mutableListOf<EntradaDic>()
            val exibicao = LinkedHashMap<Long, String>()
            for (e in pacote.indice.entradas) {
                val c = registros[e.cid]
                val nomes = e.nomes.ifEmpty { c?.let(::nomesDe).orEmpty() }
                if (nomes.isEmpty() && c == null && e.chaves.isEmpty() && e.chavesPorIdioma.isEmpty()) continue
                entradas += EntradaDic(e.cid, nomes, e.formula ?: c?.formula, e.cas ?: c?.cas, c, e.chaves, e.chavesPorIdioma)
                val nome = if (id == Idiomas.PADRAO) e.nomes.firstOrNull() ?: c?.nomeExibicao else c?.let { Nomes.composto(it, id).nome } ?: e.nomes.firstOrNull()
                nome?.let { exibicao[e.cid] = it }
            }
            return Dicionario(pacote, entradas, exibicao, textos)
        }

        private const val LIMITE_LEITURA_LOTES = 4000
    }
}
