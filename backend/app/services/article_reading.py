"""Published/editor contract: Unicode source characters, excluding whitespace."""
import re
import frontmatter

_WHITESPACE = re.compile(r"[\t\n\r\f\v \u0085\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]")


def count_body_characters(body: str) -> int:
    return len(_WHITESPACE.sub("", body))


def count_article_source(source: str) -> int:
    """Exclude valid leading YAML metadata; don't block saving malformed drafts."""
    try:
        body = frontmatter.loads(source).content
    except Exception:
        body = source
    return count_body_characters(body)