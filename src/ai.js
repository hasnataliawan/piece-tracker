// Calls the two AI endpoints. The API key never reaches the browser.
function headers(settings) {
  const h = { "Content-Type": "application/json" };
  if (settings.appToken) h["x-app-token"] = settings.appToken;
  return h;
}

async function post(path, body, settings) {
  const base = settings.apiBase || "";
  const res = await fetch(`${base}${path}`, { method: "POST", headers: headers(settings), body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

/** Shrink a photo to at most 1600 px and JPEG, so uploads stay small. */
export async function photoToBase64(file, maxSide = 1600) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return dataUrl.split(",")[1];
}

export function scanPhoto(image, parts, settings) {
  return post("/api/scan", { image, mediaType: "image/jpeg", parts: parts.map(({ code, name }) => ({ code, name })) }, settings);
}

export function ask(question, state) {
  // Settings like the app token stay on the device.
  const { appToken, apiBase, ...settings } = state.settings;
  return post("/api/ask", { question, state: { ...state, settings } }, state.settings);
}
