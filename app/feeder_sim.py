"""Simulated Wi-Fi feeder: a separate program that behaves like a real device.

    python -m app.feeder_sim --id abc123                      # the id is shown on the website
    python -m app.feeder_sim --id abc123 --speed 3600         # one hour passes every second
    python -m app.feeder_sim --id abc123 --hopper 100         # almost empty hopper
    python -m app.feeder_sim --id abc123 --server https://... # website on another computer

Every 2 seconds it takes the schedule and commands (GET /api/feeder/{id}/schedule) and sends its state
and events (POST /api/feeder/{id}/events). Without a connection it keeps feeding by the saved schedule
and delivers the events later. Needs only Python, no extra packages.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import timedelta

from .feeder import CAPACITY_G, FeederDevice, utc_now

POLL_SEC = 2
TEXT = {
    "schedule": lambda e: f"new schedule: {e['count']} meals a day",
    "dispensed": lambda e: f"dispensed {e['grams']} g",
    "refill": lambda e: "hopper refilled",
    "low": lambda e: f"LOW FOOD: {e['grams']} g left",
    "empty": lambda e: "HOPPER IS EMPTY",
    "limit": lambda e: f"refused: daily norm of {e['grams']} g is already given",
}


def request(url: str, body: dict | None = None) -> dict:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=5) as res:
        return json.load(res)


def main() -> None:
    p = argparse.ArgumentParser(description="PetFit simulated feeder")
    p.add_argument("--id", required=True, help="feeder id shown on the website")
    p.add_argument("--server", default="http://127.0.0.1:8000")  # "localhost" is slow on Windows
    p.add_argument("--speed", type=float, default=1, help="how many times faster than real time the clock runs")
    p.add_argument("--hopper", type=float, default=CAPACITY_G, help="food in the hopper at the start, g")
    args = p.parse_args()

    url = f"{args.server.rstrip('/')}/api/feeder/{args.id}"
    device = FeederDevice(args.hopper)
    start, started = utc_now(), time.monotonic()
    printed: set[str] = set()
    online = None
    print(f"PetFit feeder '{args.id}', hopper {device.hopper_g:.0f} g. Ctrl+C to unplug.", flush=True)

    while True:
        now = start + timedelta(seconds=(time.monotonic() - started) * args.speed)
        error = None
        try:
            device.sync(request(f"{url}/schedule"), now)
        except (urllib.error.URLError, OSError, ValueError) as e:
            if isinstance(e, urllib.error.HTTPError) and e.code == 422:
                sys.exit("The server does not accept this id: use the one shown on the website.")
            error = e
        device.tick(now)                       # feeding does not depend on the connection
        for e in device.events:
            if e["uid"] not in printed:
                printed.add(e["uid"])
                print(f"  {e['at'].replace('T', ' ')}  {TEXT[e['type']](e)}", flush=True)
        if error is None:
            try:
                request(f"{url}/events", device.report(now))
                device.events.clear()
            except (urllib.error.URLError, OSError, ValueError) as e:
                error = e
        if (error is None) != online:
            online = error is None
            print("connected to " + args.server if online else "no connection, feeding by the saved schedule", flush=True)
        time.sleep(POLL_SEC)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nunplugged")
