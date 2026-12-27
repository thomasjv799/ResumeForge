FROM python:3.12-slim AS tectonic
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN set -eu; \
    case "$TARGETARCH" in \
      arm64) arch=aarch64; sum=b10954a95404f3ab2328d2fa59a5ebab8e657f893fab096f98be8db7c0c979b8 ;; \
      amd64) arch=x86_64; sum=8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7 ;; \
      *) echo "Unsupported: $TARGETARCH"; exit 1 ;; \
    esac; \
    curl -fsSL -o /t.tar.gz "https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%400.17.0/tectonic-0.17.0-$arch-unknown-linux-musl.tar.gz"; \
    echo "$sum  /t.tar.gz" | sha256sum -c -; \
    tar -xzf /t.tar.gz -C /usr/local/bin tectonic

FROM python:3.12-slim AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
COPY --from=tectonic /usr/local/bin/tectonic /usr/local/bin/tectonic
RUN useradd --create-home --uid 10001 app
WORKDIR /srv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy TECTONIC_CACHE_DIR=/srv/texcache HOME=/home/app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-cache
COPY app ./app
COPY warm.tex warm.py ./
RUN TECTONIC_ONLINE=1 BUILD_TIMEOUT=900 .venv/bin/python warm.py && .venv/bin/python warm.py && chmod -R a+rX texcache
USER app
EXPOSE 8001
HEALTHCHECK --interval=5s --timeout=3s --retries=12 CMD [".venv/bin/python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8001/health')"]
CMD [".venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001", "--no-access-log"]

# docker build --target test -t rf-documents-test . && docker run --rm --network none rf-documents-test
FROM runtime AS test
USER root
RUN uv sync --frozen --no-cache
COPY tests ./tests
USER app
CMD [".venv/bin/pytest", "-q", "-p", "no:cacheprovider"]

# The last stage is what gets built by default.
FROM runtime
