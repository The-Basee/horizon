// temporary: says why the installed app cannot draw on Windows
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9222' }
const agent = spawn(process.argv[2], { stdio: ['pipe', 'pipe', 'inherit'], env })
const lines = createInterface({ input: agent.stdout })[Symbol.asyncIterator]()
let id = 0
const send = (m) => agent.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`)
const ask = async (method, params) => { send({ id: ++id, method, params }); while (true) { const { value } = await lines.next(); const a = JSON.parse(value); if (a.id === id) return a.result ?? a.error } }
const call = async (name, args = {}) => { const t = Date.now(); const r = await ask('tools/call', { name, arguments: args }); const text = (r.content ?? []).map((c) => c.text ?? c.mimeType).join('\n'); console.log(`> ${name} ${Date.now() - t} ms: ${text.slice(0, 300)}`); return text }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
setTimeout(() => { console.log('stopped after 100 s'); process.exit(0) }, 100_000)
await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'diagnose', version: '1' } })
send({ method: 'notifications/initialized' })
await call('list_projects')
let tab
for (let i = 0; i < 40 && !tab; i++) { tab = await fetch('http://127.0.0.1:9222/json').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); if (!tab) await wait(250) }
console.log('page', tab?.url)
const ws = new WebSocket(tab.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let n = 0
const open = new Map()
const cdp = (method, params = {}, sessionId) => new Promise((r) => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params, sessionId })) })
const watch = async (s) => { for (const m of ['Runtime.enable', 'Log.enable', 'Network.enable', 'Debugger.enable']) await cdp(m, {}, s); await cdp('Debugger.setPauseOnExceptions', { state: 'all' }, s); await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, s); await cdp('Runtime.runIfWaitingForDebugger', {}, s) }
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data)
  if (m.id) return open.get(m.id)?.(m)
  const p = m.params
  if (m.method === 'Target.attachedToTarget') { console.log('WORKER', p.targetInfo.type, p.targetInfo.url); watch(p.sessionId) }
  if (m.method === 'Debugger.paused') { console.log('EXCEPTION', p.reason, JSON.stringify(p.data).slice(0, 900)); for (const f of p.callFrames.slice(0, 6)) console.log('   at', f.functionName, f.url, f.location.lineNumber, f.location.columnNumber); cdp('Debugger.resume', {}, m.sessionId) }
  if (m.method === 'Log.entryAdded') console.log('LOG', p.entry.level, p.entry.text.slice(0, 400), p.entry.url)
  if (m.method === 'Runtime.consoleAPICalled') console.log('CONSOLE', JSON.stringify(p.args).slice(0, 400))
  if (m.method === 'Network.loadingFailed') console.log('NETWORK', p.type, p.errorText, p.blockedReason, p.corsErrorStatus)
  if (m.method === 'Network.responseReceived' && p.response.status >= 400) console.log('STATUS', p.response.status, p.response.url, p.response.remoteIPAddress, p.response.remotePort, JSON.stringify(p.response.headers))
}
await watch()
const text = await call('open_project', { name: 'Diagnose', create: true })
const project_id = text.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)[0]
await call('edit_diagram', { project_id, operations: [{ op: 'add_component', ref: 'a', name: 'REST API', icon: 'go' }, { op: 'add_component', ref: 'b', name: 'PostgreSQL 16', icon: 'postgresql' }, { op: 'connect', from: 'a', to: 'b', label: 'SQL' }] })
const e = `(async()=>{const u='/assets/elk-worker.min-CrqHDrIe.js';const out={};
const r=await fetch(u);out.page_fetch=[r.status,(await r.text()).length,[...r.headers].join(' ; ')];
out.page_worker=await new Promise((d)=>{const w=new Worker(u);w.onmessage=(m)=>d('answers '+JSON.stringify(m.data).slice(0,80));w.onerror=(x)=>d('error '+x.message);w.postMessage({id:1,cmd:'register',algorithms:['layered']});setTimeout(()=>d('silent'),5000)});
return JSON.stringify(out)})()`
console.log('CHECK', (await cdp('Runtime.evaluate', { expression: e, awaitPromise: true })).result?.result?.value)
for (let i = 0; i < 1; i++) { await call('render_diagram', { project_id }); await wait(2000) }
process.exit(0)
