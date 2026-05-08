type StreamAskAiArgs = {
  prompt: string;
  onChunk: (chunk: string) => void;
  signal?: AbortSignal;
};

function getApiBaseUrl() {
  const fromEnv = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (fromEnv && fromEnv.trim()) || "http://127.0.0.1:8000";
}

export async function streamAskAi({ prompt, onChunk, signal }: StreamAskAiArgs) {
  const res = await fetch(`${getApiBaseUrl()}/ask-ai-stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt }),
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Request failed (${res.status})`);
  }

  if (!res.body) {
    throw new Error("Streaming not supported by this response.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk(decoder.decode(value));
  }
}

