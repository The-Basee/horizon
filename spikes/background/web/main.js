// the same way as the layout of the app: an event arrives, a worker computes, a command brings the answer back
const { core, event } = window.__TAURI__
const worker = new Worker('worker.js')
worker.onmessage = ({ data }) => core.invoke('answer', data)
event.listen('question', ({ payload }) => worker.postMessage(payload)).then(() => core.invoke('ready'))
