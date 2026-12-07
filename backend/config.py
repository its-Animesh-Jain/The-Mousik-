from ipaddress import ip_address
from urllib.parse import urlsplit


def normalize_database_url(url: str) -> str:
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+asyncpg://", 1)
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url


def validate_production_configuration(
    app_env: str,
    frontend_url: str,
    database_url: str,
) -> None:
    if app_env not in {"development", "test", "production"}:
        raise RuntimeError("APP_ENV must be development, test, or production")
    if app_env != "production":
        return

    if not database_url.startswith("postgresql+asyncpg://"):
        raise RuntimeError("Production requires DATABASE_URL to use PostgreSQL with asyncpg")

    try:
        parsed_origin = urlsplit(frontend_url)
        hostname = parsed_origin.hostname
    except ValueError as error:
        raise RuntimeError("Production FRONTEND_URL must be a valid HTTPS origin") from error

    try:
        is_loopback = bool(hostname and ip_address(hostname).is_loopback)
    except ValueError:
        is_loopback = False

    if (
        parsed_origin.scheme != "https"
        or not hostname
        or parsed_origin.path not in {"", "/"}
        or parsed_origin.query
        or parsed_origin.fragment
        or parsed_origin.username
        or parsed_origin.password
        or hostname.lower() == "localhost"
        or is_loopback
    ):
        raise RuntimeError("Production FRONTEND_URL must be an HTTPS origin without a path")