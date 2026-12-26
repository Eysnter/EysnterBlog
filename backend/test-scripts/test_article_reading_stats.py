"""Reading stats use a cross-language body-source contract (no DB or storage)."""
import os
import tempfile
import unittest
from datetime import date, datetime
from types import SimpleNamespace
from unittest.mock import Mock, patch
# Standalone test: even if launched without wrapper variables, never reach live DB/storage.
_test_dir = tempfile.TemporaryDirectory(prefix='article-reading-test-')
os.environ.update(ENV_FILE='.env.test', ENVIRONMENT='development',
                  DATABASE_URL='sqlite:///' + (_test_dir.name + '/fixture.sqlite').replace('\\', '/'),
                  MINIO_ENDPOINT='127.0.0.1:19000', MINIO_ACCESS_KEY='fixture',
                  MINIO_SECRET_KEY='fixture-safe', MINIO_BUCKET_NAME='fixture',
                  MINIO_SECURE='false', REDIS_URL='redis://127.0.0.1:16379/15')
from app.services.article_reading import count_body_characters, count_article_source

class ArticleReadingStatsTest(unittest.TestCase):
    def test_markdown_code_mixed_scripts_and_unicode(self):
        body = '# 中文 Heading\n\n**加粗** `const x = 1;`\n\n😀 终'
        self.assertEqual(count_body_characters(body), 29)
        self.assertEqual(count_body_characters('A\u0085B\uFEFFC😀'), 4)
        self.assertEqual(count_body_characters(' \r\n\t'), 0)
        self.assertEqual(count_body_characters('字' * 251), 251)
        raw = '---\ntitle: 不计算标题\ntags: [中文, test]\n---\n' + body
        self.assertEqual(count_article_source(raw), 29)
        self.assertEqual(count_article_source(body), 29)

    def test_public_api_recounts_loaded_body_without_mutating_legacy_row(self):
        from app.services.published_articles import published
        body = '# 中文 Heading\n\n**加粗** `const x = 1;`\n\n😀 终'
        raw = '---\ntitle: 不计算标题\npublished: 2020-01-01\n---\n' + body
        row = SimpleNamespace(id=6, title='Fixture', description='', published=date(2020, 1, 1),
                              created_at=datetime(2020, 1, 1), updated_at=datetime(2020, 1, 1),
                              object_name='fixture', file_size=len(raw.encode()), tags='', category='',
                              pinned=False, word_count=1)
        db = Mock()
        db.query.return_value.filter.return_value.order_by.return_value = [row]
        with patch('app.services.published_articles.MDFileService') as service:
            service.return_value.minio_service.get_file_content.return_value = raw
            result = list(published(db, include_body=True))
        self.assertEqual(result[0]['words'], 29)
        self.assertEqual(result[0]['body'], body)
        self.assertEqual(row.word_count, 1)
        db.commit.assert_not_called()

if __name__ == '__main__':
    unittest.main()