const JSON_HEADERS = { "Content-Type": "application/json" };

async function handleJson(res) {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore parse errors
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchCapabilities() {
  const res = await fetch("/api/capabilities");
  return handleJson(res);
}

export async function fetchSamples() {
  const res = await fetch("/api/samples");
  return handleJson(res);
}

export async function startSession(language) {
  const res = await fetch("/api/session/start", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ language }),
  });
  return handleJson(res);
}

export async function sendTurn(sessionId, transcript) {
  const res = await fetch(`/api/session/${sessionId}/turn`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ transcript }),
  });
  return handleJson(res);
}

export async function fetchPacket(sessionId) {
  const res = await fetch(`/api/session/${sessionId}/packet`);
  return handleJson(res);
}

export async function downloadPacketPdf(sessionId) {
  const res = await fetch(`/api/session/${sessionId}/packet/pdf`);
  if (res.status === 503) {
    const err = new Error(
      "PDF rendering requires Docker/Linux — JSON/QR preview is ready offline"
    );
    err.isPdfUnavailable = true;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`PDF download failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `seva-action-packet-${sessionId.slice(0, 8)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function wipeSession(sessionId) {
  const res = await fetch(`/api/session/${sessionId}`, {
    method: "DELETE",
  });
  return handleJson(res);
}
