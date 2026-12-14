"""Сбор последних текстовых публикаций открытых каналов через Telegram API."""
import argparse
import asyncio
import getpass
import json
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from rich_text import message_text
from telethon import TelegramClient, errors, types

ROOT = Path(__file__).resolve().parent
DEFAULT_CHANNELS = ["vgrby", "grodnonewsby", "trkgrodno", "grodnoplus", "newgrodno"]


async def collect_channel(client, channel, limit):
    """limit задаёт число текстовых публикаций, включая подписи к медиа."""
    entity = await client.get_entity(channel)
    if not isinstance(entity, types.Channel) or not entity.broadcast or not entity.username:
        raise ValueError(f"{channel}: требуется открытый вещательный канал")
    posts = []
    async for message in client.iter_messages(entity):
        text = message_text(message)
        if not text:
            continue
        posts.append({
            "type": "message",
            "id": message.id,
            "date": message.date.astimezone(timezone.utc).isoformat(),
            "text": text,
        })
        if len(posts) >= limit:
            break
    return {"name": entity.title, "id": entity.id, "username": entity.username,
            "source": "telegram_api", "messages": posts}


async def main(channels, limit, login_only=False):
    api_id = int(os.getenv("TG_API_ID") or input("api_id: ").strip())
    api_hash = os.getenv("TG_API_HASH") or getpass.getpass("api_hash: ").strip()
    if api_id <= 0 or not re.fullmatch(r"[a-fA-F0-9]{32}", api_hash):
        raise ValueError("Проверьте api_id и api_hash.")
    session_dir = Path(os.environ["LOCALAPPDATA"]) / "TelegramCourseMonitor"
    session_dir.mkdir(parents=True, exist_ok=True)
    client = TelegramClient(str(session_dir / "collector"), api_id, api_hash)
    try:
        await client.start(phone=lambda: input("Телефон с кодом страны: ").strip(),
                           code_callback=lambda: getpass.getpass("Код входа Telegram: ").strip(),
                           password=lambda: getpass.getpass("Пароль двухэтапной проверки: "))
        if login_only:
            if not await client.get_me():
                raise ValueError("Не удалось подтвердить вход.")
            print("Вход подтверждён. Сессия сохранена. Сбор публикаций не запускался.")
            return 0
        parent = ROOT / "exports"
        parent.mkdir(exist_ok=True)
        run = Path(tempfile.mkdtemp(prefix=datetime.now().strftime("%Y%m%d-%H%M%S-"), dir=parent))
        failed = False
        for channel in channels:
            try:
                data = await collect_channel(client, channel, limit)
            except errors.FloodWaitError as exc:
                print(f"Telegram запросил паузу {exc.seconds} с. Готовые файлы в {run}.")
                return 1
            except (ValueError, errors.RPCError) as exc:
                print(f"{channel}: {exc}")
                failed = True
                continue
            path = run / (data["username"] + ".json")
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            tmp.replace(path)
            print(f"{len(data['messages'])} публикаций → {path}")
        return int(failed)
    finally:
        await client.disconnect()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("channels", nargs="*", default=DEFAULT_CHANNELS, help="имена публичных каналов")
    parser.add_argument("--limit", type=int, default=200, help="число текстовых постов на канал")
    parser.add_argument("--login-only", action="store_true", help="только авторизация")
    args = parser.parse_args()
    channels = [c.removeprefix("@") for c in args.channels]
    if args.limit < 1 or any(not re.fullmatch(r"[A-Za-z0-9_]+", c) for c in channels):
        parser.error("Укажите положительный лимит и имена каналов, например @vgrby.")
    try:
        raise SystemExit(asyncio.run(main(channels, args.limit, args.login_only)))
    except (ValueError, OSError, errors.RPCError) as exc:
        parser.exit(1, f"Сбор прерван: {exc}\n")


