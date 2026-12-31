import hmac
import json
import os
import secrets
from urllib.parse import urlencode, urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response

router = APIRouter(prefix="/api/auth/github", tags=["authentication"])


def _oauth_settings() -> tuple[str, str, str, str]:
    client_id = os.environ.get("GITHUB_CLIENT_ID", "").strip()
    client_secret = os.environ.get("GITHUB_CLIENT_SECRET", "").strip()
    redirect_uri = os.environ.get("GITHUB_REDIRECT_URI", "").strip()
    frontend_origin = os.environ.get(
        "FRONTEND_ORIGIN", "https://smartarjun045.github.io"
    ).strip().rstrip("/")
    if not client_id or not client_secret or not redirect_uri:
        raise HTTPException(
            status_code=503,
            detail="GitHub OAuth is not configured on the server.",
        )
    redirect_parts = urlsplit(redirect_uri)
    frontend_parts = urlsplit(frontend_origin)
    if (
        redirect_parts.scheme != "https"
        or not redirect_parts.netloc
        or redirect_parts.username
        or redirect_parts.password
        or redirect_parts.query
        or redirect_parts.fragment
        or not redirect_parts.path.endswith("/api/auth/github/callback")
        or frontend_parts.scheme != "https"
        or not frontend_parts.netloc
        or frontend_parts.username
        or frontend_parts.password
        or frontend_parts.path not in ("", "/")
        or frontend_parts.query
        or frontend_parts.fragment
    ):
        raise HTTPException(
            status_code=503,
            detail="GitHub OAuth requires HTTPS redirect and frontend URLs.",
        )
    return client_id, client_secret, redirect_uri, frontend_parts.geturl().rstrip("/")


@router.get("/start")
async def start_github_oauth(
    role: str = Query("buyer", pattern="^(buyer|builder|owner)$"),
) -> Response:
    try:
        client_id, _, redirect_uri, frontend_origin = _oauth_settings()
    except HTTPException as error:
        frontend_origin = os.environ.get(
            "FRONTEND_ORIGIN", "https://smartarjun045.github.io"
        ).strip().rstrip("/")
        return _popup_response({"error": error.detail}, frontend_origin, error.status_code)
    state = secrets.token_urlsafe(32)
    response = RedirectResponse(
        "https://github.com/login/oauth/authorize?"
        + urlencode(
            {
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "scope": "read:user user:email",
                "state": state,
            }
        ),
        status_code=302,
    )
    response.set_cookie(
        "github_oauth_state",
        f"{state}.{role}",
        max_age=600,
        httponly=True,
        secure=True,
        samesite="lax",
        path="/api/auth/github",
    )
    return response


@router.get("/callback", name="github_oauth_callback")
async def github_oauth_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
) -> HTMLResponse:
    _, client_secret, redirect_uri, frontend_origin = _oauth_settings()
    state_cookie = request.cookies.get("github_oauth_state", "")
    cookie_state, separator, role = state_cookie.partition(".")
    clear_cookie = {
        "key": "github_oauth_state",
        "path": "/api/auth/github",
        "secure": True,
        "httponly": True,
        "samesite": "lax",
    }

    if error:
        response = _popup_response(
            {"error": "GitHub authorization was cancelled."},
            frontend_origin,
            status_code=400,
        )
        response.delete_cookie(**clear_cookie)
        return response

    if (
        not code
        or not state
        or not separator
        or role not in {"buyer", "builder", "owner"}
        or not hmac.compare_digest(cookie_state, state)
    ):
        response = _popup_response(
            {"error": "GitHub authorization could not be verified. Please retry."},
            frontend_origin,
            status_code=400,
        )
        response.delete_cookie(**clear_cookie)
        return response

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            token_response = await client.post(
                "https://github.com/login/oauth/access_token",
                data={
                    "client_id": os.environ["GITHUB_CLIENT_ID"],
                    "client_secret": client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                },
                headers={"Accept": "application/json"},
            )
            token_response.raise_for_status()
            token_data = token_response.json()
            if not isinstance(token_data, dict):
                raise ValueError("GitHub returned an invalid token response.")
            access_token = token_data.get("access_token")
            if not isinstance(access_token, str) or not access_token:
                raise ValueError("GitHub did not return an access token.")

            headers = {
                "Accept": "application/vnd.github+json",
                "Authorization": f"Bearer {access_token}",
                "X-GitHub-Api-Version": "2022-11-28",
            }
            profile_response = await client.get(
                "https://api.github.com/user", headers=headers
            )
            profile_response.raise_for_status()
            profile = profile_response.json()
            if not isinstance(profile, dict):
                raise ValueError("GitHub returned an invalid user profile.")
            login = profile.get("login")
            profile_id = profile.get("id")
            if not isinstance(login, str) or not isinstance(profile_id, int):
                raise ValueError("GitHub returned an invalid user profile.")

            email_response = await client.get(
                "https://api.github.com/user/emails", headers=headers
            )
            email_response.raise_for_status()
            emails = email_response.json()
            if not isinstance(emails, list):
                raise ValueError("GitHub returned an invalid email response.")
            email = next(
                (
                    item["email"]
                    for item in emails
                    if isinstance(item, dict)
                    and item.get("primary") is True
                    and item.get("verified") is True
                    and isinstance(item.get("email"), str)
                ),
                None,
            )
            if not isinstance(email, str) or not email:
                raise ValueError(
                    "Add a verified email address to your GitHub account and retry."
                )

            name = profile.get("name")
            if not isinstance(name, str) or not name.strip():
                name = login
            result = {
                "id": f"gh-{profile_id}",
                "name": name.strip(),
                "email": email,
                "avatar": (
                    profile.get("avatar_url")
                    if isinstance(profile.get("avatar_url"), str)
                    and profile.get("avatar_url", "").startswith("https://")
                    else None
                ),
                "role": role,
                "provider": "github",
            }
    except (httpx.HTTPError, ValueError, KeyError):
        response = _popup_response(
            {"error": "GitHub sign-in failed while verifying your account. Please retry."},
            frontend_origin,
            status_code=502,
        )
        response.delete_cookie(**clear_cookie)
        return response

    from workspace_api import social_session
    from starlette.concurrency import run_in_threadpool
    auth = await run_in_threadpool(social_session, "github", profile_id, result["name"], email, role)
    response = _popup_response({"profile": auth["user"], "token": auth["token"]}, frontend_origin)
    response.delete_cookie(**clear_cookie)
    return response


def _popup_response(
    payload: dict[str, object], frontend_origin: str, status_code: int = 200
) -> HTMLResponse:
    serialized = json.dumps(payload, separators=(",", ":")).replace("<", "\\u003c")
    safe_origin = json.dumps(frontend_origin).replace("<", "\\u003c")
    body = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'">
<title>GitHub sign-in</title></head><body>
<p>Completing sign-in…</p>
<script>
const result = {serialized};
if (window.opener) {{
  window.opener.postMessage({{ type: 'smartestate:github-auth', ...result }}, {safe_origin});
  window.close();
}} else {{
  document.body.textContent = result.error || 'Return to the planning platform to continue.';
}}
</script></body></html>"""
    return HTMLResponse(
        body,
        status_code=status_code,
        headers={
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
        },
    )
