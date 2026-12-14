"""Local archive of imported posts. A batch commits as a single transaction."""
import json
import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path

DATABASE = Path(__file__).with_name("monitor.sqlite3")


def archive(batch=(), database=None):
    records = []
    for post in batch:
        if not isinstance(post, dict):
            raise ValueError("Invalid post")
        key, channel, day, text = (post.get(k) for k in ("key", "channel", "day", "text"))
        if not all(isinstance(v, str) and v for v in (key, channel, day, text)):
            raise ValueError("Invalid fields")
        date.fromisoformat(day)
        identity = json.loads(key)
        if not isinstance(identity, list) or len(identity) != 2 or not all(isinstance(v, str) for v in identity):
            raise ValueError("Invalid message identity")
        prediction = post.get("bert")
        if prediction not in (None, -1, 0, 1):
            raise ValueError("Invalid prediction")
        source = post.get("source")
        if source is not None and not isinstance(source, str):
            raise ValueError("Invalid link")
        confidence = post.get("confidence")
        if confidence is not None and (not isinstance(confidence, (float, int)) or not 0 <= confidence <= 1):
            raise ValueError("Invalid confidence")
        records.append((key, channel, day, text, source, prediction, confidence, post.get("published") if isinstance(post.get("published"),str) else None))
    with closing(sqlite3.connect(database or DATABASE, timeout=10)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("""CREATE TABLE IF NOT EXISTS posts (
            key TEXT PRIMARY KEY, channel TEXT NOT NULL, day TEXT NOT NULL,
            text TEXT NOT NULL, source TEXT, bert INTEGER CHECK(bert IN (-1,0,1))
        )""")
        db.execute("BEGIN IMMEDIATE")
        if "confidence" not in {row["name"] for row in db.execute("PRAGMA table_info(posts)")}:
            db.execute("ALTER TABLE posts ADD COLUMN confidence REAL")
        if "published" not in {row["name"] for row in db.execute("PRAGMA table_info(posts)")}:
            db.execute("ALTER TABLE posts ADD COLUMN published TEXT")
        db.executemany("""INSERT INTO posts (key,channel,day,text,source,bert,confidence,published) VALUES (?,?,?,?,?,?,?,?)
            ON CONFLICT(key) DO UPDATE SET channel=excluded.channel, day=excluded.day,
            published=coalesce(excluded.published, CASE WHEN posts.day=excluded.day THEN posts.published END),
            text=excluded.text, source=coalesce(excluded.source, posts.source),
            confidence=CASE WHEN posts.text=excluded.text AND excluded.bert IS NULL
                            THEN posts.confidence ELSE excluded.confidence END,
            bert=CASE WHEN posts.text=excluded.text THEN coalesce(excluded.bert,posts.bert)
                      ELSE excluded.bert END""", records)
        return [dict(row) for row in db.execute("SELECT * FROM posts ORDER BY day DESC,key")]
