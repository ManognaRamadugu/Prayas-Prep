import { supabase } from "./supabase";

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:3001";

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  const token = session?.access_token;
  if (error || !token) {
    throw new Error("Your login session has expired. Please sign in again.");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message.join(" ")
      : payload?.message || payload?.error || "Request failed.";
    throw new Error(message);
  }

  return payload as T;
}
