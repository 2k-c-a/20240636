# Vercel 배포

배포용 저장소: https://github.com/2k-c-a/20240636

FastAPI 앱 하나에서 `/web/…` 웹페이지와 `/api/…` API를 함께 제공합니다.
DB와 이메일 인증은 기존 Supabase 프로젝트를 사용합니다.

## 저장소 구성

이 배포용 저장소의 Vercel Root Directory는 `.`(저장소 최상위)입니다.
`mobile/web` 폴더의 내용만 새 저장소 최상위에 업로드했다면 Root Directory는 `.`입니다.
어느 경우든 frontend와 backend는 같은 루트 아래에 있어야 합니다.
`.env`, `.venv`, `.vercel`은 GitHub에 업로드하지 않습니다.

배포 루트의 `pyproject.toml`과 `requirements.txt`에 실행 의존성을 명시하고,
`pyproject.toml`이 `backend.app.main:app`을 실행 대상으로 지정합니다.
Python 버전은 `.python-version`으로 3.12를 지정합니다.
정적 파일도 FastAPI를 거치므로 페이지별 CSP와 공통 보안 헤더를 유지합니다.

## Vercel 설정

1. Add New → Project에서 `2k-c-a/20240636` 저장소를 가져옵니다.
2. 위 구조에 맞춰 Root Directory를 설정합니다.
3. Framework Preset은 FastAPI로 선택합니다. Build Command와 Output Directory는 별도 덮어쓰기를 하지 않습니다.
4. Environment Variables에 아래 값을 Production 환경으로 등록합니다.

| 변수 | 값 |
|---|---|
| SUPABASE_URL | Supabase 프로젝트의 HTTPS API URL |
| SUPABASE_PUBLISHABLE_KEY | 해당 프로젝트의 Publishable key |
| APP_ORIGIN | 실제 운영 도메인, 예: https://example.vercel.app (경로 없이) |
| BUS_API_KEY | 공공데이터포털 경기도 버스도착정보 서비스 키 (수업 실습: 버스·관광) |
| BUS_DIRECTION_KEY | (선택) 경기도 버스노선 조회 서비스 키. 없으면 BUS_API_KEY 사용 |
| GG_API_KEY | 경기데이터드림 인증키 (수업 실습: 관광). 없으면 샘플 5건만 나옴 |
| TOUR_API_KEY | (선택) 한국관광공사 TourAPI 키. 없으면 BUS_API_KEY 사용 |
| TMDB_API_KEY | TMDB API 키 또는 읽기 액세스 토큰 (수업 실습: 영화) |

현재 일반 사용자 API는 SUPABASE_SECRET_KEY를 사용하지 않으므로 등록하지 않습니다.
최초 배포 후 운영 도메인이 확정되면 APP_ORIGIN을 맞추고 다시 배포합니다.
환경변수 변경은 새 배포에 반영됩니다.
Preview 주소는 Production 주소와 다르므로 인증을 검증하려면 별도 주소 설정이 필요합니다.

## Supabase 설정

Authentication → URL Configuration에서 Site URL을 APP_ORIGIN과 같게 설정하고,
Redirect URLs에 `https://실제운영도메인/web/html/auth-callback.html`을 추가합니다.
기존 로컬 개발용 콜백 주소가 필요하면 유지합니다.
DB는 초기화하지 말고, 아직 적용되지 않은 migration만 확인해 적용합니다.
DB 적용 절차는 `../supabase/README.md`를 참고합니다.

## 배포 후 확인

- `/`: `/web/html/index.html`로 이동하고 CSS·JS·이미지가 로드됨
- `/api/health`: `{"status":"ok"}` (DB 연결까지 검사하지는 않음)
- `/api/config`: `auth_enabled: true`, 운영 APP_ORIGIN 확인
- `/web/html/visualizer.html`: 예제 선택과 재생
- 회원가입 → 확인 메일 → 로그인 → 프로필 생성 → 게시글 작성·수정·삭제
- `/web/html/map.html`: 지도 표시
- `/.env`, `/backend/.env`, `/web/.env`: 404
- HTML 응답에 Content-Security-Policy 헤더가 있으며 Supabase 연결이 차단되지 않음

로컬 테스트 통과와 실제 Vercel 배포 성공은 별도로 확인해야 합니다.

참고: https://vercel.com/docs/frameworks/backend/fastapi

## 의존성 누락 방지

Vercel용 `pyproject.toml`에는 `[project].dependencies`도 명시합니다. 실행 대상만 지정하고 의존성 목록을 비워 두면 배포 환경에서 `ModuleNotFoundError`가 발생할 수 있습니다. `pyproject.toml`, 루트 `requirements.txt`, `backend/requirements.txt`의 실행 의존성 버전을 함께 유지하세요.

## 수업 실습 페이지

홈 화면의 「수업 실습 내용」 상자에서 `/web/practice/weather`(날씨), `movie`(영화), `tour`(관광), `bus`(버스)로 이동합니다.
영화·버스·관광은 `/api/practice/…`(backend/app/routers/practice.py)가 위 키를 붙여 외부 API를 중계하므로 키가 브라우저로 나가지 않습니다.
날씨는 키가 필요 없는 외부 API를 브라우저가 직접 부릅니다.
이 경로에는 CDN·지도 타일·외부 사진을 허용하는 별도 CSP(`practice_headers`)가 적용됩니다.
