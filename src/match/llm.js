const ENDPOINT = "/.netlify/functions/llm";

export async function llmAvailable() {
  try {
    const res = await fetch(ENDPOINT, { method: "GET" });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.enabled);
  } catch {
    return false;
  }
}

export async function rewriteWithLlm(job, cv, missing = []) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ job, cv, missing }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The LLM is not available right now.");
  return data;
}

export async function writeLetter(job, cv, missing = []) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ job, cv, missing, kind: "letter" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The LLM is not available right now.");
  return data;
}
