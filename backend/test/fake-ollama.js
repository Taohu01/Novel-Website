// A stand-in for Ollama (https://docs.ollama.com/api) so the tests need no model installed.
// It speaks the same NDJSON as the real /api/chat; the model name picks what happens:
//   good        a short answer, one word at a time
//   thinker     reasoning in message.thinking first, then the answer
//   tags        reasoning written inline as <think>…</think>, split across chunks
//   oldschool   rejects the `think` switch with 400, answers without it
//   broken      two words, then an error object (Ollama failing midway)
//   cutoff      two words, then the connection drops without done:true
//   stall       two words, then silence
//   silent      never answers at all
//   blank       done:true with no text
//   long        an answer cut short by the token limit (done_reason "length")
// Any other name is "not installed" (404).
// `answer` is the words to say, or a function that picks them from the request.
import http from 'node:http'

const ANSWER = ['**ภาพรวม**\n', 'เดือนนี้', 'เหลือเงิน ', '12,700 บาท\n', '- ', 'หนี้อยู่ที่ ', '14.0%', ' ของเงินเข้า']
const MODELS = ['good', 'thinker', 'tags', 'oldschool', 'broken', 'cutoff', 'stall', 'silent', 'blank', 'long']

export function startFakeOllama(port, { delay = 15, models = MODELS, answer = ANSWER } = {}) {
  const log = { requests: [], aborted: 0 }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/api/tags') {
      const list = models.map((name) => ({
        name: `${name}:latest`,
        model: `${name}:latest`,
        modified_at: '2026-01-01T00:00:00Z',
        size: 6_000_000_000,
        digest: 'f'.repeat(64),
        details: { format: 'gguf', family: 'qwen', families: ['qwen'], parameter_size: '9.0B', quantization_level: 'Q4_K_M' },
      }))
      // An embedding model cannot chat and must not be offered.
      list.push({ name: 'nomic-embed-text:latest', model: 'nomic-embed-text:latest', size: 1, details: { family: 'nomic-bert' } })
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ models: list }))
    }
    if (req.method !== 'POST' || req.url !== '/api/chat') return res.writeHead(404).end('404 page not found')

    let raw = ''
    for await (const chunk of req) raw += chunk
    const body = JSON.parse(raw)
    log.requests.push(body)
    const reply = typeof answer === 'function' ? answer(body) : answer
    const kind = String(body.model).replace(/:latest$/, '')
    const json = (status, value) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
    if (!models.includes(kind)) return json(404, { error: `model '${body.model}' not found` })
    if (kind === 'oldschool' && 'think' in body) return json(400, { error: `registry.ollama.ai/library/${body.model} does not support thinking` })

    let gone = false
    res.on('close', () => {
      if (!res.writableEnded) {
        gone = true
        log.aborted++
      }
    })
    if (kind === 'silent') return // hold the request open

    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
    const line = (value) => res.write(JSON.stringify({ model: body.model, created_at: new Date().toISOString(), ...value }) + '\n')
    const say = (message) => line({ message: { role: 'assistant', content: '', ...message }, done: false })
    const done = (done_reason = 'stop') => {
      line({ message: { role: 'assistant', content: '' }, done: true, done_reason, total_duration: 1, eval_count: reply.length })
      res.end()
    }

    if (kind === 'blank') return done()
    if (kind === 'thinker') {
      for (const thought of ['SECRET-REASONING ', 'ต้องดูหนี้ก่อน ']) {
        say({ thinking: thought })
        await sleep(delay)
      }
    }
    const words = kind === 'tags' ? ['<thi', 'nk>SECRET-', 'REASONING</th', 'ink>\n\n', ...reply] : reply
    for (const [i, word] of words.entries()) {
      if (gone) return
      say({ content: word })
      await sleep(delay)
      if (i === 1 && kind === 'broken') return res.end(JSON.stringify({ error: 'an error was encountered while running the model' }) + '\n')
      if (i === 1 && kind === 'cutoff') return res.destroy()
      if (i === 1 && kind === 'stall') return
    }
    done(kind === 'long' ? 'length' : 'stop')
  })

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${port}`,
        log,
        stop: () => new Promise((r) => (server.closeAllConnections(), server.close(r))),
      }),
    )
  })
}
