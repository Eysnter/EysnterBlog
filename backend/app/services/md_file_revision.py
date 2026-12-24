"""Revision policy: exact previous source, private, bounded and fail closed."""
import re

import yaml
from sqlalchemy.orm import Session

from app.core.storage_paths import MD_FILES_PREFIX
from app.models.md_file import MDFile
from app.models.md_file_revision import MDFileRevision

MAX_REVISIONS = 20
MAX_SOURCE_BYTES = 2 * 1024 * 1024


class _UniqueSafeLoader(yaml.SafeLoader):
    pass


def _unique_mapping(loader, node, deep=False):
    loader.flatten_mapping(node)
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in result:
            raise ValueError("Duplicate frontmatter key")
        result[key] = loader.construct_object(value_node, deep=deep)
    return result


_UniqueSafeLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _unique_mapping
)


def protected_metadata(meta) -> bool:
    if meta is None:
        return False
    if not isinstance(meta, dict):
        return True
    for key, value in meta.items():
        if not isinstance(key, str):
            return True
        key = key.strip().lower()
        if key == "encrypted" and value is not False:
            return True
        if key == "password" and not (
            value is None or isinstance(value, str) and not value.strip()
        ):
            return True
    return False


def protected_source(raw: str) -> bool:
    """A broken/ambiguous frontmatter header must not permit revision storage."""
    if not isinstance(raw, str):
        return True
    source = raw.lstrip("\ufeff \r\n\t")
    if not source.startswith("---"):
        return False
    lines = source.splitlines()
    # A conventional horizontal rule may look like a header: fail closed.
    if not re.fullmatch(r"---\s*", lines[0]):
        return True
    header = []
    size = 0
    for line in lines[1:]:
        if re.fullmatch(r"(---|\.\.\.)\s*", line):
            try:
                meta = yaml.load("\n".join(header), Loader=_UniqueSafeLoader)
                return protected_metadata(meta)
            except Exception:
                return True
        size += len(line) + 1
        if size > 65536:
            return True
        header.append(line)
    return True


def protected_file(file: MDFile) -> bool:
    # parsed_metadata is a cache and may retain a removed password when
    # a later source has no frontmatter. The exact current source is checked
    # separately on every read and write; the live DB encryption flag is
    # intentionally treated independently.
    return bool(file.encrypted)


def read_current_source(storage, file: MDFile) -> str:
    """Use the existing object location, including legacy public fallback."""
    try:
        return storage.get_file_content(file.object_name)
    except Exception:
        if file.is_public and not file.object_name.startswith("public/"):
            return storage.get_file_content(
                f"{MD_FILES_PREFIX}{file.object_name.rsplit('/', 1)[-1]}"
            )
        raise


def purge_revisions(db: Session, file_id: int) -> None:
    db.query(MDFileRevision).filter_by(file_id=file_id).delete(synchronize_session=False)


def prepare_revisions(
    db: Session,
    file: MDFile,
    previous: str,
    next_source: str,
    next_encrypted,
) -> None:
    """Stage history changes in the caller's article-write transaction."""
    if (
        protected_file(file)
        or next_encrypted is True
        or protected_source(previous)
        or protected_source(next_source)
    ):
        purge_revisions(db, file.id)
        return
    if previous == next_source or len(previous.encode("utf-8")) > MAX_SOURCE_BYTES:
        return
    db.add(MDFileRevision(
        file_id=file.id,
        title=file.title,
        content=previous,
        source_updated_at=file.updated_at,
        source_etag=file.etag,
    ))
    db.flush()
    old_ids = [row.id for row in db.query(MDFileRevision.id)
               .filter_by(file_id=file.id).order_by(MDFileRevision.id.desc())
               .offset(MAX_REVISIONS).with_for_update().all()]
    if old_ids:
        db.query(MDFileRevision).filter(MDFileRevision.id.in_(old_ids)).delete(
            synchronize_session=False
        )
