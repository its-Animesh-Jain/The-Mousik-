import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import httpx
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from config import normalize_database_url, validate_production_configuration
from database import Base, enable_sqlite_foreign_keys, engine, get_db
from main import FRONTEND_URL, app
from models import Playlist, PlaylistTrack, User
from services.auth import create_access_token
from services.ytmusic import MusicServiceError


class ApiTests(unittest.IsolatedAsyncioTestCase):
    def test_production_database_and_origin_requirements(self):
        self.assertEqual(
            normalize_database_url("postgres://user:pass@db.example/app"),
            "postgresql+asyncpg://user:pass@db.example/app",
        )
        self.assertEqual(
            normalize_database_url("postgresql://user:pass@db.example/app"),
            "postgresql+asyncpg://user:pass@db.example/app",
        )
        validate_production_configuration(
            "production",
            "https://music.example.com",
            "postgresql+asyncpg://user:pass@db.example/app",
        )

        for frontend_url, database_url in (
            ("https://music.example.com", "sqlite+aiosqlite:///./mousike.db"),
            ("http://music.example.com", "postgresql+asyncpg://user:pass@db.example/app"),
            ("https://localhost:5173", "postgresql+asyncpg://user:pass@db.example/app"),
            ("https://music.example.com/path", "postgresql+asyncpg://user:pass@db.example/app"),
        ):
            with self.subTest(frontend_url=frontend_url, database_url=database_url):
                with self.assertRaises(RuntimeError):
                    validate_production_configuration("production", frontend_url, database_url)

    async def asyncSetUp(self):
        self.test_engine = create_async_engine(
            "sqlite+aiosqlite://",
            poolclass=StaticPool,
        )
        enable_sqlite_foreign_keys(self.test_engine)
        async with self.test_engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

        self.session_factory = async_sessionmaker(self.test_engine, expire_on_commit=False)

        async def get_test_db():
            async with self.session_factory() as session:
                yield session

        self.test_db_override = get_test_db
        app.dependency_overrides[get_db] = get_test_db
        self.client = AsyncClient(
            transport=ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://test",
        )

    async def asyncTearDown(self):
        await self.client.aclose()
        app.dependency_overrides.pop(get_db, None)
        await self.test_engine.dispose()

    async def register(self, email="listener@example.com", password="correct-horse-42", name="Listener"):
        return await self.client.post(
            "/auth/register",
            json={"email": email, "password": password, "display_name": name},
        )

    async def test_authentication_validation_and_expiration(self):
        self.assertEqual((await self.client.get("/health")).json(), {
            "status": "ok",
            "app": "The Mousikē",
            "database": "ok",
        })
        self.assertEqual((await self.client.get("/auth/me")).status_code, 401)
        self.assertEqual((await self.register(email="not-an-email")).status_code, 422)
        self.assertEqual((await self.register(password="short")).status_code, 422)
        self.assertEqual((await self.register(password="x" * 73)).status_code, 422)
        self.assertEqual((await self.register(name="   ")).status_code, 422)

        registered = await self.register()
        self.assertEqual(registered.status_code, 201)
        data = registered.json()
        self.assertEqual(data["user"]["displayName"], "Listener")
        self.assertTrue(data["access_token"])
        self.assertEqual((await self.register()).status_code, 409)

        headers = {"Authorization": f"Bearer {data['access_token']}"}
        profile = await self.client.get("/auth/me", headers=headers)
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.json()["email"], "listener@example.com")

        login = await self.client.post(
            "/auth/login",
            data={"username": "listener@example.com", "password": "correct-horse-42"},
        )
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["user"]["id"], data["user"]["id"])
        self.assertEqual((await self.client.post(
            "/auth/login",
            data={"username": "listener@example.com", "password": "incorrect-password"},
        )).status_code, 401)
        self.assertEqual((await self.client.post(
            "/auth/login",
            data={"username": "listener@example.com", "password": "x" * 73},
        )).status_code, 401)

        expired = create_access_token(
            {"sub": data["user"]["id"]},
            expires_delta=timedelta(seconds=-1),
        )
        self.assertEqual((await self.client.get(
            "/auth/me",
            headers={"Authorization": f"Bearer {expired}"},
        )).status_code, 401)

    async def test_health_reports_database_failures_and_cors_is_restricted(self):
        class UnavailableDatabase:
            async def execute(self, statement):
                raise RuntimeError("database is unavailable")

        async def get_unavailable_db():
            yield UnavailableDatabase()

        app.dependency_overrides[get_db] = get_unavailable_db
        try:
            response = await self.client.get("/health")
            self.assertEqual(response.status_code, 503)
        finally:
            app.dependency_overrides[get_db] = self.test_db_override

        allowed = await self.client.get("/health", headers={"Origin": FRONTEND_URL})
        self.assertEqual(allowed.headers.get("access-control-allow-origin"), FRONTEND_URL)
        denied = await self.client.get("/health", headers={"Origin": "https://untrusted.example"})
        self.assertIsNone(denied.headers.get("access-control-allow-origin"))

    async def test_liked_songs_and_playlist_crud_are_user_scoped(self):
        self.assertEqual((await self.client.get("/library/liked")).status_code, 401)
        first = (await self.register()).json()
        headers = {"Authorization": f"Bearer {first['access_token']}"}
        track = {
            "videoId": "abcdefghijk",
            "title": "Test Track",
            "artist": "Test Artist",
            "album": "Test Album",
            "durationSeconds": 180,
            "thumbnailUrl": None,
        }

        self.assertEqual((await self.client.get("/library/liked", headers=headers)).json(), {"songs": []})
        self.assertEqual((await self.client.post("/library/liked", json=track, headers=headers)).status_code, 201)
        self.assertEqual((await self.client.post("/library/liked", json=track, headers=headers)).status_code, 201)
        self.assertEqual(len((await self.client.get("/library/liked", headers=headers)).json()["songs"]), 1)
        self.assertTrue((await self.client.get(
            "/library/liked/abcdefghijk/status",
            headers=headers,
        )).json()["liked"])
        self.assertEqual((await self.client.delete(
            "/library/liked/abcdefghijk",
            headers=headers,
        )).status_code, 204)
        self.assertFalse((await self.client.get(
            "/library/liked/abcdefghijk/status",
            headers=headers,
        )).json()["liked"])

        self.assertEqual((await self.client.post(
            "/library/playlists",
            json={"name": "   "},
            headers=headers,
        )).status_code, 422)
        playlist_response = await self.client.post(
            "/library/playlists",
            json={"name": "Favorites", "description": "A test playlist"},
            headers=headers,
        )
        self.assertEqual(playlist_response.status_code, 201)
        playlist_id = playlist_response.json()["id"]
        added = await self.client.post(
            f"/library/playlists/{playlist_id}/tracks",
            json=track,
            headers=headers,
        )
        self.assertEqual(added.status_code, 201)
        self.assertEqual(added.json()["position"], 0)
        playlists = await self.client.get("/library/playlists", headers=headers)
        self.assertEqual(playlists.status_code, 200)
        self.assertEqual(playlists.json()["playlists"][0]["id"], playlist_id)
        detail = await self.client.get(f"/library/playlists/{playlist_id}", headers=headers)
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["tracks"][0]["videoId"], "abcdefghijk")
        track_id = detail.json()["tracks"][0]["id"]
        self.assertEqual((await self.client.delete(
            f"/library/playlists/{playlist_id}/tracks/{track_id}",
            headers=headers,
        )).status_code, 204)
        detail = await self.client.get(f"/library/playlists/{playlist_id}", headers=headers)
        self.assertEqual(detail.json()["tracks"], [])
        self.assertEqual((await self.client.post(
            f"/library/playlists/{playlist_id}/tracks",
            json=track,
            headers=headers,
        )).status_code, 201)

        second = (await self.register(
            email="another@example.com",
            name="Another Listener",
        )).json()
        other_headers = {"Authorization": f"Bearer {second['access_token']}"}
        self.assertEqual((await self.client.get(
            f"/library/playlists/{playlist_id}",
            headers=other_headers,
        )).status_code, 404)

        self.assertEqual((await self.client.delete(
            f"/library/playlists/{playlist_id}",
            headers=headers,
        )).status_code, 204)
        async with self.session_factory() as session:
            remaining = await session.execute(select(PlaylistTrack).where(
                PlaylistTrack.playlist_id == playlist_id
            ))
            self.assertEqual(remaining.scalars().all(), [])

    async def test_sqlite_foreign_keys_are_enabled(self):
        if engine.dialect.name != "sqlite":
            self.skipTest("The app is not configured to use SQLite")
        async with self.test_engine.connect() as connection:
            result = await connection.exec_driver_sql("PRAGMA foreign_keys")
            self.assertEqual(result.scalar_one(), 1)

        async with self.session_factory() as session:
            session.add(Playlist(user_id="missing-user", name="Orphaned"))
            with self.assertRaises(IntegrityError):
                await session.commit()

    async def test_search_and_stream_endpoints_validate_and_call_integrations(self):
        self.assertEqual((await self.client.get("/search", params={"q": "test"})).status_code, 401)
        self.assertEqual((await self.client.get("/stream/abcdefghijk")).status_code, 401)

        account = (await self.register()).json()
        headers = {"Authorization": f"Bearer {account['access_token']}"}
        self.assertEqual((await self.client.get(
            "/search",
            params={"q": "", "limit": 1},
            headers=headers,
        )).status_code, 422)
        self.assertEqual((await self.client.get(
            "/search",
            params={"q": "test", "limit": 51},
            headers=headers,
        )).status_code, 422)
        self.assertEqual((await self.client.get(
            "/stream/invalid",
            headers=headers,
        )).status_code, 400)

        songs = [{"videoId": "abcdefghijk", "title": "Test Track"}]
        with patch("routes.search.ytmusic.search_songs", return_value=songs) as search_songs:
            response = await self.client.get(
                "/search",
                params={"q": "test", "limit": 1},
                headers=headers,
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {"songs": songs})
            search_songs.assert_called_once_with("test", limit=1)

        with patch("routes.search.ytmusic.get_home", return_value=[]) as get_home:
            response = await self.client.get("/search/home", headers=headers)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {"shelves": []})
            get_home.assert_called_once_with()

        with patch(
            "routes.search.ytmusic.search_songs",
            side_effect=MusicServiceError("upstream failure"),
        ):
            self.assertEqual((await self.client.get(
                "/search",
                params={"q": "test"},
                headers=headers,
            )).status_code, 502)

        with patch(
            "routes.search.ytmusic.get_home",
            side_effect=MusicServiceError("upstream failure"),
        ):
            self.assertEqual((await self.client.get(
                "/search/home",
                headers=headers,
            )).status_code, 502)

        stream_data = {
            "url": "https://cdn.example.test/audio",
            "ext": "webm",
            "duration": 180,
        }
        with patch("routes.stream.resolve_stream_url", return_value=stream_data) as resolve_stream:
            response = await self.client.get("/stream/abcdefghijk", headers=headers)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {
                "ext": stream_data["ext"],
                "duration": stream_data["duration"],
            })
            self.assertNotIn("url", response.json())
            resolve_stream.assert_called_once_with("abcdefghijk")

        with patch("routes.stream.resolve_stream_url", return_value=None):
            self.assertEqual((await self.client.get(
                "/stream/abcdefghijk",
                headers=headers,
            )).status_code, 502)

    async def test_audio_proxy_preserves_range_and_returns_single_content_type(self):
        account = (await self.register()).json()

        class FakeUpstreamResponse:
            status_code = 206
            headers = {
                "content-type": "audio/webm",
                "content-length": "6",
                "content-range": "bytes 0-5/100",
                "accept-ranges": "bytes",
            }

            async def aiter_bytes(self, chunk_size):
                yield b"audio!"

            async def aclose(self):
                return None

        upstream = FakeUpstreamResponse()
        mock_client = AsyncMock()
        mock_client.build_request = Mock(return_value=object())
        mock_client.send.return_value = upstream
        mock_client.aclose = AsyncMock()

        with (
            patch("routes.stream.resolve_stream_url", return_value={
                "url": "https://cdn.example.test/audio",
                "ext": "webm",
                "duration": 180,
            }),
            patch("routes.stream.httpx.AsyncClient", return_value=mock_client),
            patch("database.AsyncSessionLocal", self.session_factory),
        ):
            response = await self.client.get(
                "/stream/abcdefghijk/audio",
                params={"token": account["access_token"]},
                headers={"Range": "bytes=0-5"},
            )

        self.assertEqual(response.status_code, 206)
        self.assertEqual(response.headers.get("content-type"), "audio/webm")
        self.assertEqual(response.headers.get("content-range"), "bytes 0-5/100")
        self.assertEqual(response.content, b"audio!")
        self.assertEqual(
            mock_client.build_request.call_args.kwargs["headers"]["Range"],
            "bytes=0-5",
        )

    async def test_lyrics_endpoint_authentication_and_service_responses(self):
        self.assertEqual((await self.client.get(
            "/lyrics",
            params={"title": "Test Track", "artist": "Test Artist"},
        )).status_code, 401)
        account = (await self.register()).json()
        headers = {"Authorization": f"Bearer {account['access_token']}"}
        self.assertEqual((await self.client.get("/lyrics", headers=headers)).status_code, 422)

        response_data = {
            "syncedLyrics": "[00:01.00]Test line",
            "plainLyrics": "Test line",
        }
        service_response = SimpleNamespace(status_code=200, json=Mock(return_value=response_data))
        service_client = AsyncMock()
        service_client.__aenter__.return_value = service_client
        service_client.get.return_value = service_response
        with patch(
            "routes.lyrics.httpx.AsyncClient",
            return_value=service_client,
        ):
            response = await self.client.get(
                "/lyrics",
                params={"title": "Test Track", "artist": "Test Artist", "duration": 180},
                headers=headers,
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {
                "synced": response_data["syncedLyrics"],
                "plain": response_data["plainLyrics"],
                "hasSynced": True,
            })
            service_client.get.assert_awaited_once_with(
                "https://lrclib.net/api/get",
                params={"track_name": "Test Track", "artist_name": "Test Artist", "duration": 180},
            )

        for status_code, expected in ((404, 404), (503, 502)):
            service_response = SimpleNamespace(status_code=status_code, json=Mock(return_value={}))
            service_client = AsyncMock()
            service_client.__aenter__.return_value = service_client
            service_client.get.return_value = service_response
            with patch(
                "routes.lyrics.httpx.AsyncClient",
                return_value=service_client,
            ):
                response = await self.client.get(
                    "/lyrics",
                    params={"title": "Missing Track", "artist": "Unknown Artist"},
                    headers=headers,
                )
                self.assertEqual(response.status_code, expected)

        service_client = AsyncMock()
        service_client.__aenter__.return_value = service_client
        service_client.get.side_effect = httpx.ConnectError("service unavailable")
        with patch("routes.lyrics.httpx.AsyncClient", return_value=service_client):
            response = await self.client.get(
                "/lyrics",
                params={"title": "Test Track", "artist": "Test Artist"},
                headers=headers,
            )
            self.assertEqual(response.status_code, 502)

    async def test_sqlite_data_survives_reopening_the_database(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "persistence-test.db"
            url = f"sqlite+aiosqlite:///{database_path.as_posix()}"
            first_engine = create_async_engine(url)
            async with first_engine.begin() as connection:
                await connection.run_sync(Base.metadata.create_all)
            first_sessions = async_sessionmaker(first_engine, expire_on_commit=False)
            async with first_sessions() as session:
                user = User(
                    email="persisted@example.com",
                    hashed_password="test-hash",
                    display_name="Persisted Listener",
                )
                session.add(user)
                await session.commit()
                user_id = user.id
            await first_engine.dispose()

            reopened_engine = create_async_engine(url)
            reopened_sessions = async_sessionmaker(reopened_engine, expire_on_commit=False)
            async with reopened_sessions() as session:
                persisted = await session.get(User, user_id)
                self.assertIsNotNone(persisted)
                self.assertEqual(persisted.email, "persisted@example.com")
            await reopened_engine.dispose()


if __name__ == "__main__":
    unittest.main()
