package net.saibatudo.quimica.ai.nlu

import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.saibatudo.quimica.ai.model.Bloco
import net.saibatudo.quimica.ai.model.Resposta
import net.saibatudo.quimica.data.model.Trecho
import net.saibatudo.quimica.data.repository.Pacote
import net.saibatudo.quimica.domain.Idiomas
import net.saibatudo.quimica.domain.Texto
import net.saibatudo.quimica.domain.Textos
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Modos didáticos do explicador `/api/ask` (espelha `ASK_MODOS` em `api/_lib/validate.js` e `web/src/quimica/js/nuvem.js`). */
enum class ModoExplicacao(val id: String) {
    RESUMO("resumo"),
    PASSO_A_PASSO("passo_a_passo"),
    APROFUNDAR("aprofundar")
}

data class TrechoAsk(val id: String, val texto: String)

data class ExplicacaoIa(
    val texto: String,
    val modelo: String?,
    val modo: ModoExplicacao,
    val fontes: List<String> = emptyList(),
    val aviso: String? = null
)

enum class FalhaExplicacao { DESLIGADA, LIMITE, INDISPONIVEL, REJEITADA, RECUSA_INDEVIDA, INVALIDA }

/**
 * Cliente do explicador na nuvem (`POST <API_BASE_URL>ask`, api/_lib/validate.js).
 * Só é chamado com consentimento explícito (toque em "Explicar com IA"); nunca envia recusas de segurança nem dados pessoais.
 * A fidelidade numérica e a segurança continuam validadas no servidor antes da resposta chegar ao app.
 */
class CloudAskClient(
    private val http: OkHttpClient,
    private val endpoint: String,
    private val clientName: String = "android"
) {
    private val json = "application/json; charset=utf-8".toMediaType()

    sealed interface Resultado {
        data class Ok(val explicacao: ExplicacaoIa) : Resultado
        data class Falhou(val motivo: FalhaExplicacao) : Resultado
    }

    suspend fun explicar(
        pergunta: String,
        contexto: String,
        trechos: List<TrechoAsk>,
        idioma: String,
        nivel: String,
        modo: ModoExplicacao,
        installId: String,
        anterior: String? = null,
        timeoutMs: Long = 50_000
    ): Resultado = withContext(Dispatchers.IO) {
        val qLimpa = pergunta.trim().take(MAX_Q)
        if (qLimpa.length < 3) return@withContext Resultado.Falhou(FalhaExplicacao.INVALIDA)
        val corpo = JsonObject().apply {
            addProperty("q", qLimpa)
            if (contexto.isNotBlank()) addProperty("context", contexto.trim().take(MAX_CONTEXT))
            if (trechos.isNotEmpty()) {
                val arr = JsonArray()
                var soma = 0
                for (tr in trechos.take(MAX_TRECHOS)) {
                    val id = tr.id.trim()
                    val txt = tr.texto.trim().take(MAX_TRECHO_TEXTO)
                    if (!TRECHO_ID_RX.matches(id) || txt.isEmpty()) continue
                    if (soma + txt.length > MAX_TRECHOS_TOTAL) break
                    soma += txt.length
                    arr.add(JsonObject().apply {
                        addProperty("id", id)
                        addProperty("texto", txt)
                    })
                }
                if (arr.size() > 0) add("trechos", arr)
            }
            addProperty("idioma", Idiomas.normalizar(idioma) ?: Idiomas.PADRAO)
            addProperty("nivel", nivel)
            addProperty("modo", modo.id)
            if (!anterior.isNullOrBlank()) addProperty("anterior", anterior.trim().take(MAX_ANTERIOR))
            addProperty("v", 1)
            addProperty("client", clientName)
            addProperty("iid", installId)
        }.toString()

        val req = Request.Builder().url(endpoint).post(corpo.toRequestBody(json)).build()
        val cliente = http.newBuilder()
            .callTimeout(timeoutMs, TimeUnit.MILLISECONDS)
            .readTimeout(timeoutMs, TimeUnit.MILLISECONDS)
            .build()

        try {
            cliente.newCall(req).execute().use { r ->
                val txt = r.body?.string().orEmpty().take(32_001)
                if (!r.isSuccessful) {
                    val obj = runCatching { JsonParser.parseString(txt).asJsonObject }.getOrNull()
                    val erro = obj?.get("error")?.takeIf { it.isJsonPrimitive }?.asString
                    val reason = obj?.get("reason")?.takeIf { it.isJsonPrimitive }?.asString
                    return@withContext Resultado.Falhou(
                        when {
                            r.code == 503 && erro == "disabled" -> FalhaExplicacao.DESLIGADA
                            r.code == 503 && erro == "budget" -> FalhaExplicacao.LIMITE
                            r.code == 429 -> FalhaExplicacao.LIMITE
                            r.code == 422 && reason == "recusa_indevida" -> FalhaExplicacao.RECUSA_INDEVIDA
                            r.code == 422 -> FalhaExplicacao.REJEITADA
                            else -> FalhaExplicacao.INDISPONIVEL
                        }
                    )
                }
                if (txt.length > 32_000) return@withContext Resultado.Falhou(FalhaExplicacao.INVALIDA)
                val raiz = JsonParser.parseString(txt).takeIf { it.isJsonObject }?.asJsonObject
                    ?: return@withContext Resultado.Falhou(FalhaExplicacao.INVALIDA)
                if (raiz.get("ok")?.takeIf { it.isJsonPrimitive }?.asBoolean != true) {
                    return@withContext Resultado.Falhou(FalhaExplicacao.INVALIDA)
                }
                val answer = raiz.get("answer")?.takeIf { it.isJsonPrimitive }?.asString?.trim().orEmpty()
                if (answer.isEmpty()) return@withContext Resultado.Falhou(FalhaExplicacao.INVALIDA)
                val modelo = raiz.get("model")?.takeIf { it.isJsonPrimitive }?.asString?.trim()?.takeIf { it.isNotEmpty() }
                val aviso = raiz.get("aviso")?.takeIf { it.isJsonPrimitive }?.asString?.trim()?.takeIf { it.isNotEmpty() }
                val fontes = raiz.get("fontes")?.takeIf { it.isJsonArray }?.asJsonArray
                    ?.mapNotNull { it.takeIf { el -> el.isJsonPrimitive }?.asString?.trim()?.takeIf { s -> s.isNotEmpty() } }
                    ?.distinct().orEmpty()
                Resultado.Ok(ExplicacaoIa(texto = answer, modelo = modelo, modo = modo, fontes = fontes, aviso = aviso))
            }
        } catch (_: IOException) {
            Resultado.Falhou(FalhaExplicacao.INDISPONIVEL)
        } catch (_: RuntimeException) {
            Resultado.Falhou(FalhaExplicacao.INVALIDA)
        }
    }

    companion object {
        const val MAX_Q = 300
        const val MAX_CONTEXT = 4000
        const val MAX_ANTERIOR = 240
        const val MAX_TRECHOS = 6
        const val MAX_TRECHO_TEXTO = 1100
        const val MAX_TRECHOS_TOTAL = 4800
        private val TRECHO_ID_RX = Regex("^[A-Za-z0-9._:-]{1,80}$")

        /** Monta contexto compacto e determinístico a partir da resposta local do aparelho (sem números inventados). */
        fun montarContextoLocal(resposta: Resposta, textos: Textos): String {
            val linhas = mutableListOf<String>()
            if (resposta.titulo.isNotBlank()) linhas += resposta.titulo.trim()
            for (b in resposta.blocos) {
                when (b) {
                    is Bloco.Destaque -> if (b.texto.isNotBlank()) linhas += b.texto.trim()
                    is Bloco.Paragrafo -> if (b.texto.isNotBlank()) linhas += b.texto.trim()
                    is Bloco.Campo -> if (b.valor.isNotBlank()) linhas += "${b.rotulo}: ${b.valor}"
                    is Bloco.Lista -> b.itens.take(8).forEach { if (it.isNotBlank()) linhas += "- $it" }
                    is Bloco.Passos -> {
                        if (b.titulo.isNotBlank()) linhas += b.titulo.trim()
                        b.passos.take(10).forEachIndexed { idx, p -> linhas += "${idx + 1}. $p" }
                    }
                    is Bloco.Aviso -> if (b.texto.isNotBlank()) linhas += b.texto.trim()
                    is Bloco.Estrutura -> if (b.descricao.isNotBlank()) linhas += b.descricao.trim()
                    is Bloco.GhsBloco -> b.textosH.entries.take(6).forEach { (k, v) -> linhas += "$k: $v" }
                }
            }
            if (resposta.fontes.isNotEmpty()) {
                val nomes = resposta.fontes.mapNotNull { it.nome.takeIf { n -> n.isNotBlank() } }.distinct().take(4)
                if (nomes.isNotEmpty()) linhas += "${textos.idioma}: ${nomes.joinToString(", ")}"
            }
            return linhas.joinToString("\n").take(3500)
        }

        /** Seleciona até [maxTrechos] trechos licenciados locais do pacote ranqueados por termos + idioma ativo. */
        suspend fun selecionarTrechosParaAsk(
            pacote: Pacote,
            pergunta: String,
            idioma: String,
            maxTrechos: Int = 4
        ): List<TrechoAsk> {
            val idAlvo = Idiomas.normalizar(idioma) ?: Idiomas.PADRAO
            val tokens = Texto.nlu(pergunta).split(' ')
                .map { it.trim() }
                .filter { it.length >= 3 && it !in STOPWORDS }
                .distinct()
                .take(12)
            if (tokens.isEmpty()) return emptyList()
            val candidatos = pacote.trechos(idAlvo, tokens, reserva = true)
            if (candidatos.isEmpty()) return emptyList()

            fun textoDo(tr: Trecho): String = when {
                idAlvo == Idiomas.PADRAO -> tr.textoPt ?: tr.textoOriginal.orEmpty()
                tr.idioma == idAlvo -> tr.textoOriginal ?: tr.textoPt.orEmpty()
                else -> tr.textoOriginal ?: tr.textoPt.orEmpty()
            }.trim()

            val pontuados = candidatos.mapNotNull { tr ->
                val txt = textoDo(tr)
                if (txt.length < 30 || !TRECHO_ID_RX.matches(tr.id)) return@mapNotNull null
                val tit = Texto.nlu(listOfNotNull(tr.tituloPt, tr.titulo).joinToString(" "))
                val kw = Texto.nlu(tr.palavrasChave.joinToString(" "))
                val corpo = Texto.nlu(txt.take(900))
                var score = 0
                for (tk in tokens) {
                    if (tit.contains(tk)) score += 6
                    if (kw.contains(tk)) score += 4
                    if (corpo.contains(tk)) score += 2
                }
                if (score == 0) return@mapNotNull null
                if (tr.idioma == idAlvo) score += 3
                Triple(tr.id, txt.take(MAX_TRECHO_TEXTO), score)
            }.sortedByDescending { it.third }

            val saida = mutableListOf<TrechoAsk>()
            val vistos = HashSet<String>()
            var total = 0
            for ((id, txt, _) in pontuados) {
                if (saida.size >= maxTrechos) break
                if (!vistos.add(id)) continue
                if (total + txt.length > MAX_TRECHOS_TOTAL) continue
                total += txt.length
                saida += TrechoAsk(id, txt)
            }
            return saida
        }

        private val STOPWORDS = setOf(
            "que", "qual", "quais", "como", "para", "com", "sem", "por", "uma", "uns", "umas", "dos", "das", "nos", "nas",
            "sobre", "entre", "mais", "menos", "pode", "esta", "este", "isso", "the", "and", "for", "with", "what", "how",
            "why", "from", "into", "der", "die", "das", "und", "mit", "von", "wie", "was", "les", "des", "pour", "avec", "est",
            "los", "las", "del", "con", "por", "para", "como", "cual"
        )
    }
}
