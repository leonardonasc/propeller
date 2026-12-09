export async function getAuthenticatedUserId(
    cookie: string,
    apiUrl = process.env.API_URL,
    fetcher: typeof fetch = fetch,
) {
    if (!apiUrl) return null;
    try {
        const response = await fetcher(`${apiUrl.replace(/\/$/, "")}/users/me`, {
            headers: { cookie },
            cache: "no-store",
        });
        if (!response.ok) return null;
        const user = await response.json() as { id?: unknown };
        return typeof user.id === "string" && user.id.length <= 128 ? user.id : null;
    } catch {
        return null;
    }
}
