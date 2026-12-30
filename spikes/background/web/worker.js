// always the same amount of work, about 200 ms, so that a slower thread is visible
onmessage = ({ data: id }) => {
  const start = performance.now()
  let x = 1
  for (let i = 0; i < 2e8; i++) x = (Math.imul(x, 1664525) + 1013904223) | 0
  postMessage({ id, ms: performance.now() - start, x })
}
