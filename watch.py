"""Run periodic collection until the user closes the console or presses Ctrl+C."""
import argparse
import asyncio
import getpass
import json
import os
import re
from datetime import datetime
from pathlib import Path

from telethon import TelegramClient, errors
from collect_telegram import DEFAULT_CHANNELS, collect_channel
from model import Sentiment
from storage import archive


def save_channel(data, model):
    # Use the exact same composite key as JSON import in the browser.
    existing = {p["key"]:p for p in archive()}
    batch = []
    for msg in data["messages"]:
        key = json.dumps([str(data["id"]),str(msg["id"])],separators=(",",":"))
        post = dict(key=key, channel=data["name"], day=msg["date"][:10], published=msg["date"],
                    source=f"{data['username']}/{msg['id']}", text=msg["text"])
        old = existing.get(key)
        if old and all(old[k] == v for k,v in post.items()) and old["confidence"] is not None:
            continue
        batch.append(post)
    if batch:
        predictions = model.predict([p["text"] for p in batch], detailed=True)
        for post, prediction in zip(batch, predictions, strict=True):
            post.update(prediction)
        archive(batch)
    return len(batch)


async def monitor(client, channels, limit, interval, model, sleep=asyncio.sleep):
    while True:
        delay = interval * 60
        for channel in channels:
            try:
                data = await collect_channel(client, channel, limit)
                changed = save_channel(data, model)
                print(f"{datetime.now():%H:%M} @{channel} · добавлено или обновлено {changed}",flush=True)
            except errors.FloodWaitError as exc:
                delay = max(delay, exc.seconds + 1)
                print(f"Пауза по запросу Telegram: {delay} с")
                break
            except (OSError, ValueError, errors.RPCError) as exc:
                print(f"{channel}: {exc}. Повтор в следующем цикле.")
        await sleep(delay)


async def main():
    parser = argparse.ArgumentParser(description="Периодический сбор в SQLite")
    parser.add_argument("--minutes", type=int, default=30)
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("channels", nargs="*", default=DEFAULT_CHANNELS)
    args = parser.parse_args()
    names = [name.removeprefix("@") for name in args.channels]
    if min(args.minutes,args.limit)<1 or any(not re.fullmatch("[a-zA-Z0-9_]+",s) for s in names):
        parser.error("Проверьте интервал, лимит и имена каналов.")
    folder = Path(os.environ["LOCALAPPDATA"]) / "TelegramCourseMonitor"
    folder.mkdir(exist_ok=True,parents=True)
    api_id = int(os.getenv("TG_API_ID") or input("api_id: "))
    api_hash = os.getenv("TG_API_HASH") or getpass.getpass("api_hash: ").strip()
    client = TelegramClient(str(folder/"collector"),api_id,api_hash)
    try:
        await client.start(phone=lambda:input("Телефон: "),code_callback=lambda:getpass.getpass("Код Telegram: "),
                           password=lambda:getpass.getpass("Пароль двухэтапной проверки: "))
        print(f"Интервал {args.minutes} мин. Для остановки нажмите Ctrl+C.")
        await monitor(client,names,args.limit,args.minutes,Sentiment())
    finally:
        await client.disconnect()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("Сбор остановлен.")
