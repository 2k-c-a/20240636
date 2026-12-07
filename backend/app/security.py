"""학습 화면·인증 콜백의 리소스 범위와 공통 HTTP 보안 헤더."""

import re
from urllib.parse import urlsplit

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .config import AppConfig


def connection_sources(config: AppConfig | None) -> list[str]:
    if config is None or not config.auth_enabled or not config.supabase_url:
        return []
    try:
        url = urlsplit(config.supabase_url)
        if url.scheme not in ("https", "http") or url.username or url.password or not url.hostname:
            return []
        host = url.hostname.encode("idna").decode("ascii")
        if ":" in host:
            host = f"[{host}]"
        if not re.fullmatch(r"[a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\]", host):
            return []
        authority = host + (f":{url.port}" if url.port else "")
    except (ValueError, UnicodeError):
        return []
    return [f"{url.scheme}://{authority}", f"{'wss' if url.scheme == 'https' else 'ws'}://{authority}"]


def security_headers(config: AppConfig | None = None, *, map_page: bool = False) -> dict[str, str]:
    connections = " ".join(["'self'", *connection_sources(config)])
    frames = "https://maps.google.com https://www.google.com" if map_page else "'none'"
    policy = (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        f"connect-src {connections}; frame-src {frames}; "
        "media-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; "
        "form-action 'self'; frame-ancestors 'none'"
    )
    return {
        "Content-Security-Policy": policy,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    }


# 수업 실습 페이지(/web/practice/…)는 따로 만든 작은 앱이라 외부 라이브러리(CDN)·지도 타일·외부 API·사진을 쓴다.
# 사이트 본문의 엄격한 정책과 분리해, 이 경로에만 필요한 출처를 허용한다.
PRACTICE_PREFIX = "/web/practice/"
PRACTICE_SCRIPT_SOURCES = (
    "https://unpkg.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com "
    "https://dapi.kakao.com https://t1.daumcdn.net"  # 영화: 카카오 지도 SDK (키를 넣은 경우)
)


def practice_headers() -> dict[str, str]:
    policy = (
        "default-src 'self'; "
        f"script-src 'self' {PRACTICE_SCRIPT_SOURCES}; "
        # 실습 코드와 Leaflet·Bootstrap 이 요소에 직접 style 을 넣으므로 inline style 허용 (script 는 허용하지 않음)
        "style-src 'self' 'unsafe-inline' https://unpkg.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; "
        "img-src 'self' data: blob: https: http:; "
        # 날씨(open-meteo 등)·영화(TMDB·카카오)·OSM 검색은 브라우저가 직접 부르고, 버스·관광은 이 서버의 /api/practice 를 부른다
        "connect-src 'self' https:; "
        "frame-src https://www.youtube-nocookie.com https://www.youtube.com; "
        "media-src 'self'; font-src 'self' data: https://cdn.jsdelivr.net; object-src 'none'; base-uri 'none'; "
        "form-action 'self'; frame-ancestors 'self'"
    )
    return {
        "Content-Security-Policy": policy,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Referrer-Policy": "strict-origin-when-cross-origin",  # 지도 타일 서버가 Referer 를 요구함
        "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",  # "내 주변" 위치 기능
    }


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path = scope.get("path", "")
        # 실제 비밀 키를 정책에 쓰지 않는다. 외부 연결 주소는 설정된 URL의 origin만 사용한다.
        config = scope["app"].state.services.config.get() if path.startswith("/web/") and path.endswith(".html") else None
        if path.startswith(PRACTICE_PREFIX):
            values = practice_headers()
        else:
            values = security_headers(config, map_page=path == "/web/html/map.html")
        # FastAPI 개발 문서는 CDN과 생성된 inline script를 사용하므로 사이트 CSP와 분리한다.
        if path in ("/docs", "/redoc", "/docs/oauth2-redirect"):
            values.pop("Content-Security-Policy")

        async def send_secure(message: Message) -> None:
            if message["type"] == "http.response.start":
                replaced = {key.lower().encode() for key in values}
                headers = [(key, value) for key, value in message.get("headers", []) if key.lower() not in replaced]
                headers.extend((key.encode("ascii"), value.encode("ascii")) for key, value in values.items())
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, send_secure)
