from datetime import datetime

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.v1.comments import router
from app.core.database import get_db
from app.models.site_comment import SiteComment


@pytest.fixture()
def comments_client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    SiteComment.__table__.create(engine)
    factory = sessionmaker(bind=engine)
    with factory() as db:
        db.add_all(
            [
                SiteComment(
                    id=i,
                    page_key="guestbook" if i % 2 else "post:article-1",
                    nickname="Needle 100%" if i == 2 else f"Visitor {i}",
                    content="special_marker" if i == 2 else f"Comment {i}",
                    status=("approved", "pending", "hidden")[i % 3],
                    is_pinned=i == 1,
                    created_at=datetime(2026, 1, 1),
                )
                for i in range(1, 202)
            ]
        )
        db.commit()

    def local_db():
        with factory() as db:
            yield db

    app = FastAPI()
    app.include_router(router, prefix="/comments")
    app.dependency_overrides[get_db] = local_db
    with TestClient(app) as client:
        yield client
    engine.dispose()


def list_page(client, **params):
    response = client.get("/comments", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def test_pages_cover_more_than_200_comments_with_stable_order(comments_client):
    pages = [list_page(comments_client, page=i, page_size=100) for i in (1, 2, 3)]
    ids = [row["id"] for page in pages for row in page["items"]]
    assert ids == [1] + list(range(201, 1, -1))
    assert [len(page["items"]) for page in pages] == [100, 100, 1]
    assert all(page["total"] == 201 and page["total_pages"] == 3 for page in pages)
    assert pages[0]["counts"] == {
        "total": 201, "approved": 67, "pending": 67, "hidden": 67,
        "guestbook": 101, "posts": 100,
    }


def test_filter_search_global_counts_and_literal_wildcards(comments_client):
    result = list_page(comments_client, source="posts", status="hidden", q="100%")
    assert result["total"] == 1 and result["items"][0]["id"] == 2
    assert result["counts"]["total"] == 201
    assert list_page(comments_client, q="special_marker")["total"] == 1
    assert list_page(comments_client, q="special%marker")["total"] == 0
    assert list_page(comments_client, source="guestbook", q="Needle")["total"] == 0
    assert list_page(comments_client, page_key="post:article-1")["total"] == 100
    empty = list_page(comments_client, q="missing", page=999)
    assert empty["page"] == empty["total_pages"] == 1
    assert empty["items"] == [] and empty["total"] == 0


def test_delete_from_final_page_returns_preceding_page(comments_client):
    last = list_page(comments_client, page=3, page_size=100)
    assert len(last["items"]) == 1
    deleted = comments_client.delete(f"/comments/{last['items'][0]['id']}")
    assert deleted.status_code == 200
    new_last = list_page(comments_client, page=3, page_size=100)
    assert new_last["page"] == new_last["total_pages"] == 2
    assert new_last["total"] == 200 and len(new_last["items"]) == 100


@pytest.mark.parametrize("params", [{"page": 0}, {"page_size": 0}, {"page_size": 101}])
def test_invalid_pagination_is_rejected(comments_client, params):
    assert comments_client.get("/comments", params=params).status_code == 422
