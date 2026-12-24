"""Smart feeder: the device logic and the server side that talks to devices.

FeederDevice is the feeder itself (hopper, schedule, dispensing). It runs in one of two places:
  * app/feeder_sim.py: a separate program that talks to the API over HTTP, like a real Wi-Fi feeder;
  * inside the API (built-in device), so the public website works without any extra program.
A feeder id uses the built-in device until a separate program connects with the same id.

Only the standard library is used here, so the simulator runs on any laptop with Python.
"""
from __future__ import annotations

import threading
import time
import uuid
from collections import OrderedDict
from datetime import datetime, timedelta, timezone

CAPACITY_G = 1500.0
ONLINE_SEC = 15       # a device that was silent longer than this is shown as offline
LOW_DAYS = 2          # warn when the hopper has food for less than two days
CATCH_UP_DAYS = 7     # how far back missed ticks are replayed (a sleeping server or laptop)
MAX_EVENTS = 30
MAX_FEEDERS = 500     # memory limit: the least recently used feeder is forgotten


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class FeederDevice:
    """All times inside the device are the owner's local time (UTC + offset from the schedule)."""

    def __init__(self, hopper_g: float = CAPACITY_G):
        self.hopper_g = min(max(hopper_g, 0.0), CAPACITY_G)
        self.schedule: dict | None = None
        self.last_tick: datetime | None = None
        self.day = None
        self.given_g = 0.0
        self.skip: set[datetime] = set()       # meals already given early with "feed now"
        self.done_commands: list[str] = []
        self.events: list[dict] = []           # not delivered to the server yet

    # ---------- what the device does ----------
    def sync(self, desired: dict, now: datetime) -> None:
        """Take a new schedule and commands from the server. Without a new schedule the old one keeps working."""
        self.tick(now)                         # first finish what was due before this message
        new = desired.get("schedule")
        if new and new["version"] != (self.schedule or {}).get("version"):
            self.schedule = new
            self.last_tick = self._local(now)
            self.skip.clear()
            self._roll_day(self.last_tick)
            self._event("schedule", self.last_tick, count=len(new["meals"]))
        for cmd in desired.get("commands", []):
            if cmd["id"] in self.done_commands:
                continue
            self.done_commands = (self.done_commands + [cmd["id"]])[-50:]
            if cmd["type"] == "refill":
                self.hopper_g = CAPACITY_G
                self._event("refill", self._local(now), grams=CAPACITY_G)
            elif cmd["type"] == "feed_now":
                self._feed_now(now)

    def tick(self, now: datetime) -> None:
        """Give every meal that became due since the previous tick."""
        if not self.schedule:
            return
        local = self._local(now)
        start = max(self.last_tick, local - timedelta(days=CATCH_UP_DAYS))
        for at, grams in self._meals_between(start, local):
            if at in self.skip:
                self.skip.discard(at)
                continue
            self._roll_day(at)
            left_today = self.daily_g - self.given_g
            if left_today > 0.05:              # never more than the daily norm
                self._dispense(at, min(grams, left_today))
        self._roll_day(local)
        self.last_tick = max(self.last_tick, local)

    def _feed_now(self, now: datetime) -> None:
        """Give the next meal early. It is skipped at its usual time, so the daily norm is not exceeded."""
        if not self.schedule:
            return
        local = self._local(now)
        left_today = self.daily_g - self.given_g
        if left_today <= 0.05:
            self._event("limit", local, grams=round(self.daily_g, 1))
            return
        end_of_day = datetime.combine(local.date(), datetime.max.time())
        today = [m for m in self._meals_between(local, end_of_day) if m[0] not in self.skip]
        grams = today[0][1] if today else self.schedule["meals"][0]["grams"]
        if today:
            self.skip.add(today[0][0])
        self._dispense(local, min(grams, left_today))

    def _dispense(self, at: datetime, grams: float) -> None:
        given = min(grams, self.hopper_g)
        if given < 0.05:
            self._event("empty", at)
            return
        was_low = self._low()
        self.hopper_g -= given
        self.given_g += given
        self._event("dispensed", at, grams=round(given, 1))
        if given < grams - 0.05:
            self._event("empty", at)
        elif self._low() and not was_low:
            self._event("low", at, grams=round(self.hopper_g))

    # ---------- helpers ----------
    @property
    def daily_g(self) -> float:
        return sum(m["grams"] for m in self.schedule["meals"]) if self.schedule else 0.0

    def _low(self) -> bool:
        return self.hopper_g < LOW_DAYS * self.daily_g

    def _local(self, now: datetime) -> datetime:
        return now + timedelta(minutes=(self.schedule or {}).get("utc_offset_min", 0))

    def _roll_day(self, local: datetime) -> None:
        if self.day != local.date():
            self.day, self.given_g = local.date(), 0.0

    def _meals_between(self, start: datetime, end: datetime) -> list[tuple[datetime, float]]:
        """Meals with start < time <= end, in order."""
        out, day = [], start.date()
        while day <= end.date():
            for m in self.schedule["meals"]:
                at = datetime.combine(day, datetime.strptime(m["time"], "%H:%M").time())
                if start < at <= end:
                    out.append((at, m["grams"]))
            day += timedelta(days=1)
        return sorted(out)

    def _event(self, kind: str, at: datetime, **data) -> None:
        self.events.append({"uid": uuid.uuid4().hex, "type": kind, "at": at.isoformat(timespec="seconds"), **data})
        self.events = self.events[-MAX_EVENTS:]

    def report(self, now: datetime) -> dict:
        """What the device tells the server on every connection."""
        nxt = None
        if self.schedule:
            local = self._local(now)
            coming = [m for m in self._meals_between(local, local + timedelta(days=2)) if m[0] not in self.skip]
            nxt = {"at": coming[0][0].isoformat(timespec="seconds"), "grams": coming[0][1]} if coming else None
        return {"hopper_g": round(self.hopper_g, 1), "capacity_g": CAPACITY_G,
                "given_today_g": round(self.given_g, 1), "next_meal": nxt, "low": self._low(),
                "schedule": self.schedule,
                "done_commands": list(self.done_commands), "events": list(self.events)}


class FeederHub:
    """Server side: one record per feeder id, kept in memory."""

    def __init__(self):
        self._feeders: OrderedDict[str, dict] = OrderedDict()
        self._lock = threading.Lock()

    def _get(self, fid: str) -> dict:
        f = self._feeders.get(fid)
        if f is None:
            f = {"schedule": None, "commands": [], "events": [], "report": None,
                 "builtin": FeederDevice(), "last_seen": 0.0}
            self._feeders[fid] = f
            if len(self._feeders) > MAX_FEEDERS:
                self._feeders.popitem(last=False)
        self._feeders.move_to_end(fid)
        return f

    @staticmethod
    def _accept(f: dict, report: dict) -> None:
        known = {e["uid"] for e in f["events"]}     # a repeated delivery adds nothing
        fresh = [e for e in report["events"] if e["uid"] not in known]
        f["events"] = (f["events"] + fresh)[-MAX_EVENTS:]
        f["commands"] = [c for c in f["commands"] if c["id"] not in report["done_commands"]]
        f["report"] = {k: v for k, v in report.items() if k not in ("events", "done_commands")}
        if f["schedule"] is None:                   # the server was restarted, but the device remembers
            f["schedule"] = report["schedule"]
        f["last_seen"] = time.monotonic()

    def _run_builtin(self, f: dict) -> None:
        device = f["builtin"]
        if device is None:
            return
        now = utc_now()
        device.sync(f, now)
        device.tick(now)
        self._accept(f, device.report(now))
        device.events.clear()

    # ---------- website ----------
    def set_schedule(self, fid: str, schedule: dict) -> dict:
        with self._lock:
            self._get(fid)["schedule"] = {"version": uuid.uuid4().hex[:8], **schedule}
        return self.status(fid)

    def command(self, fid: str, kind: str) -> dict:
        with self._lock:
            f = self._get(fid)
            if len(f["commands"]) < 5:              # do not pile up clicks while the device is offline
                f["commands"].append({"id": uuid.uuid4().hex[:8], "type": kind})
        return self.status(fid)

    def status(self, fid: str) -> dict:
        with self._lock:
            f = self._get(fid)
            self._run_builtin(f)
            report = f["report"] or {}
            silent = time.monotonic() - f["last_seen"]
            return {"id": fid, "builtin": f["builtin"] is not None,
                    "online": bool(report) and silent <= ONLINE_SEC,
                    "synced": f["schedule"] is not None and (report.get("schedule") or {}).get("version") == f["schedule"]["version"],
                    "pending_commands": len(f["commands"]),
                    "schedule": f["schedule"], "device": f["report"], "events": f["events"][::-1]}

    # ---------- separate device ----------
    def _connect(self, f: dict) -> None:
        if f["builtin"] is not None:                # a separate device replaces the built-in one
            f.update(builtin=None, report=None, events=[])

    def desired(self, fid: str) -> dict:
        with self._lock:
            f = self._get(fid)
            self._connect(f)
            return {"schedule": f["schedule"], "commands": f["commands"]}

    def accept(self, fid: str, report: dict) -> None:
        with self._lock:
            f = self._get(fid)
            self._connect(f)
            self._accept(f, report)
