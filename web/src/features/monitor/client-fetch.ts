/** Oturum yok / süresi doldu (401): çağıran giriş sayfasına yönlendirir. */
export class OmsAuthError extends Error {
  constructor(message = "Oturum gerekli") {
    super(message);
    this.name = "OmsAuthError";
  }
}

export function loginUrlFor(path: string): string {
  return `/login?next=${encodeURIComponent(path)}`;
}

/** OMS API'sinden JSON okur (çerezli, önbelleksiz). 401 → `OmsAuthError`; diğer hatalar sunucu mesajıyla `Error`. */
export async function fetchOmsJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  if (response.status === 401) throw new OmsAuthError();
  if (!response.ok) {
    let message = `İstek başarısız (${response.status})`;
    try {
      const body = (await response.json()) as { message?: unknown };
      if (typeof body.message === "string" && body.message) message = body.message;
    } catch {
      // Gövde JSON değil: genel mesaj kalır.
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}
