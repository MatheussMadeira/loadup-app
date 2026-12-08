/**
 * Lê um corpo text/event-stream e devolve o conteúdo de cada linha `data:`.
 * Junta pedaços que chegam partidos no meio da linha.
 */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        if (line.startsWith('data:')) yield line.slice(5).trimStart();
      }
    }
    buffer += decoder.decode();
    const last = buffer.replace(/\r$/, '');
    if (last.startsWith('data:')) yield last.slice(5).trimStart();
  } finally {
    reader.releaseLock();
  }
}
