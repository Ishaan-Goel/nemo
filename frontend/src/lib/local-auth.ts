// Bypass auth for personal use — no credentials needed.
const LOCAL_USER = { name: "Ishaan", email: "ishaan@local.dev", id: "local_user_001" };
const LOCAL_TOKENS = { access_token: "local_bypass_token", user_id: "local_user_001", sub: "local_user_001" };

export function ensureLocalAuth() {
  if (typeof window === "undefined") return;
  if (!localStorage.getItem("auth_tokens")) {
    localStorage.setItem("auth_tokens", JSON.stringify(LOCAL_TOKENS));
    localStorage.setItem("user_data", JSON.stringify(LOCAL_USER));
  }
}

export function getLocalUser() {
  ensureLocalAuth();
  return LOCAL_USER;
}
