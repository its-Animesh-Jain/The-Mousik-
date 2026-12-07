from sqlalchemy import event
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase
import os
from dotenv import load_dotenv
from config import normalize_database_url

load_dotenv()

DATABASE_URL = normalize_database_url(
    os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./mousike.db")
)

_connect_args = {"ssl": "require"} if DATABASE_URL.startswith("postgresql") else {}
engine = create_async_engine(DATABASE_URL, echo=False, connect_args=_connect_args)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


def _set_sqlite_foreign_keys(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def enable_sqlite_foreign_keys(target_engine):
    if target_engine.dialect.name == "sqlite":
        event.listen(target_engine.sync_engine, "connect", _set_sqlite_foreign_keys)


enable_sqlite_foreign_keys(engine)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session


async def init_db():
    if engine.dialect.name == "sqlite":
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        return

    if engine.dialect.name == "postgresql":
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT version_num FROM alembic_version"))
        except SQLAlchemyError as error:
            raise RuntimeError(
                "Database migrations are missing; run `alembic upgrade head` before startup"
            ) from error
        return

    raise RuntimeError(f"Unsupported database dialect: {engine.dialect.name}")
