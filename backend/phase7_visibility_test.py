"""Exercise privacy filters without committing fixture rows."""
from sqlalchemy.orm import Session
from app.core.database import engine
from app.models.project_info import ProjectInfo
from app.models.sponsor import Sponsor
from app.models.game_showcase import GameShowcase
from public_sections import section

if (engine.url.host, engine.url.port, engine.url.database) != ("127.0.0.1", 15316, "phase3"):
    raise RuntimeError("Only for local preview")
with Session(engine) as db:
    db.add_all([
        ProjectInfo(name="fixture-private", url="https://example.org/private", platform="github", is_private=1),
        ProjectInfo(name="fixture-live", url="https://example.org/live", platform="github", tag="进行中"),
        Sponsor(name="fixture-secret", is_anonymous=True, message="fixture-note"),
        GameShowcase(title="fixture-restricted", is_r18=True),
    ])
    db.flush()
    projects = section("projects", db)
    assert any(p["title"] == "fixture-live" and p["phase"] == "building" for p in projects)
    assert "fixture-private" not in str(projects)
    sponsors = section("sponsors", db)
    assert "fixture-note" in str(sponsors) and "fixture-secret" not in str(sponsors)
    assert "fixture-restricted" not in str(section("games", db))
    db.rollback()
print("PASS project visibility, anonymous sponsor, restricted game")
