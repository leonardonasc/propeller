
import { headers } from "next/headers";
import {
    REQUEST_USER_CONTEXT_HEADER,
    requestUserContextSchema,
} from "../schemas/request-user-context";

const api_url = process.env.API_URL;

export async function getUser() {
    const requestHeaders = await headers();
    const userContext = requestHeaders.get(REQUEST_USER_CONTEXT_HEADER);
    if (userContext) {
        return requestUserContextSchema.parse(
            JSON.parse(decodeURIComponent(userContext)),
        );
    }

    const response = await fetch(`${api_url}/users/me`, {
        method: "GET",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            Cookie: requestHeaders.get("cookie") ?? "",
        },
    });

    if (!response.ok) {
        throw new Error("Failed to fetch user");
    }

    const result: unknown = await response.json();
    return requestUserContextSchema.parse(result);
}
