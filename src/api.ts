export async function api<T>(
  url: string,
  data?: FormData | object,
): Promise<T> {
  const headers = new Headers();
  if (sessionStorage.token)
    headers.set("Authorization", "Bearer " + sessionStorage.token);
  if (data && !(data instanceof FormData))
    headers.set("Content-Type", "application/json");
  const response = await fetch("/api/" + url, {
    headers,
    method: data ? "POST" : "GET",
    body: data instanceof FormData ? data : JSON.stringify(data),
  });
  if (response.status === 401 && !url.startsWith("auth/")) {
    sessionStorage.removeItem("token");
    window.dispatchEvent(new Event("expired"));
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw Error(
      error.message ||
        "Request failed (" + response.status + "). Check your connection.",
    );
  }
  if (response.status === 204) return undefined as T;
  if (response.headers.get("Content-Type")?.includes("image/"))
    return (await response.blob()) as T;
  return response.json();
}

export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
