package net.saibatudo.quimica

import com.google.gson.JsonParser
import kotlinx.coroutines.runBlocking
import net.saibatudo.quimica.ai.nlu.CloudAskClient
import net.saibatudo.quimica.ai.nlu.FalhaExplicacao
import net.saibatudo.quimica.ai.nlu.ModoExplicacao
import net.saibatudo.quimica.ai.nlu.TrechoAsk
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.concurrent.TimeUnit

/** Testes do cliente `/api/ask` no app Android (contrato JSON, modos/nível/idioma, seleção de trechos e códigos de erro). */
class CloudAskTest {

    private lateinit var server: MockWebServer
    private lateinit var client: CloudAskClient
    private val iid = "11111111-1111-4111-8111-111111111111"

    @Before fun subir() {
        server = MockWebServer()
        server.start()
        val http = OkHttpClient.Builder().connectTimeout(3, TimeUnit.SECONDS).readTimeout(3, TimeUnit.SECONDS).build()
        client = CloudAskClient(http, server.url("/quimica/api/ask").toString())
    }

    @After fun derrubar() {
        server.shutdown()
    }

    @Test fun enviaContratoCompletoEInterpretaResposta200() = runBlocking {
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"ok":true,"answer":"1. O mol representa a quantidade de matéria [wikipedia-pt-mol].","model":"SaibaTudoIA-Explica","fontes":["wikipedia-pt-mol"],"aviso":"Gerado por IA."}"""
            )
        )
        val res = client.explicar(
            pergunta = "o que e mol",
            contexto = "Mol: unidade de quantidade de matéria",
            trechos = listOf(TrechoAsk("wikipedia-pt-mol", "O mol é a unidade do SI para quantidade de matéria.")),
            idioma = "pt-BR",
            nivel = "superior",
            modo = ModoExplicacao.PASSO_A_PASSO,
            installId = iid,
            anterior = "massa molar da agua"
        )
        assertTrue(res is CloudAskClient.Resultado.Ok)
        val ok = (res as CloudAskClient.Resultado.Ok).explicacao
        assertEquals(ModoExplicacao.PASSO_A_PASSO, ok.modo)
        assertEquals("SaibaTudoIA-Explica", ok.modelo)
        assertEquals(listOf("wikipedia-pt-mol"), ok.fontes)

        val enviado = JsonParser.parseString(server.takeRequest().body.readUtf8()).asJsonObject
        assertEquals("o que e mol", enviado.get("q").asString)
        assertEquals("superior", enviado.get("nivel").asString)
        assertEquals("passo_a_passo", enviado.get("modo").asString)
        assertEquals("pt-BR", enviado.get("idioma").asString)
        assertEquals("massa molar da agua", enviado.get("anterior").asString)
        assertEquals("android", enviado.get("client").asString)
        assertEquals(1, enviado.get("v").asInt)
        assertEquals(1, enviado.getAsJsonArray("trechos").size())
    }

    @Test fun diferenciaRecusaIndevidaRejeitadaLimiteEDesligada() = runBlocking {
        server.enqueue(MockResponse().setResponseCode(422).setBody("""{"ok":false,"error":"rejected","reason":"recusa_indevida"}"""))
        val r1 = client.explicar("massa molar", "ctx", emptyList(), "pt-BR", "medio", ModoExplicacao.RESUMO, iid)
        assertEquals(CloudAskClient.Resultado.Falhou(FalhaExplicacao.RECUSA_INDEVIDA), r1)

        server.enqueue(MockResponse().setResponseCode(422).setBody("""{"ok":false,"error":"rejected","reason":"numero_sem_fonte"}"""))
        val r2 = client.explicar("massa molar", "ctx", emptyList(), "pt-BR", "medio", ModoExplicacao.RESUMO, iid)
        assertEquals(CloudAskClient.Resultado.Falhou(FalhaExplicacao.REJEITADA), r2)

        server.enqueue(MockResponse().setResponseCode(503).setBody("""{"ok":false,"error":"disabled"}"""))
        val r3 = client.explicar("massa molar", "ctx", emptyList(), "pt-BR", "medio", ModoExplicacao.RESUMO, iid)
        assertEquals(CloudAskClient.Resultado.Falhou(FalhaExplicacao.DESLIGADA), r3)

        server.enqueue(MockResponse().setResponseCode(429).setBody("""{"ok":false,"error":"rate_limit"}"""))
        val r4 = client.explicar("massa molar", "ctx", emptyList(), "pt-BR", "medio", ModoExplicacao.RESUMO, iid)
        assertEquals(CloudAskClient.Resultado.Falhou(FalhaExplicacao.LIMITE), r4)
    }

    @Test fun selecionaTrechosLocaisDoPacoteFixture() = runBlocking {
        val trechos = CloudAskClient.selecionarTrechosParaAsk(TestData.Fixture.pacote, "o que e mol", "pt-BR")
        assertTrue("deve encontrar trecho sobre mol no fixture", trechos.any { it.id == "wikipedia-pt-mol" })
    }
}
