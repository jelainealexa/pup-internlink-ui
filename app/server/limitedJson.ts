export async function limitedJson(request: Request): Promise<unknown> {
  const deny = (status: number) => new Response(null, { status });
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return deny(415);
  if (request.headers.get("sec-fetch-site") === "cross-site") return deny(403);
  const reader = request.body?.getReader();
  if (!reader) return deny(400);
  try {
    let bytes = 0,
      body = "";
    const decoder = new TextDecoder("utf-8", { fatal: true });
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 8192) {
        await reader.cancel();
        return deny(413);
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return deny(400);
  }
}
