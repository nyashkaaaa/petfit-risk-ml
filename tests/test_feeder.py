"""Feeder logic. Run: python -m unittest discover tests"""
import unittest
from datetime import datetime, timedelta

from app.feeder import CAPACITY_G, FeederDevice, FeederHub

DAY = datetime(2026, 12, 24)
MEALS = [{"time": "08:00", "grams": 20.0}, {"time": "14:00", "grams": 20.0}, {"time": "20:00", "grams": 20.0}]


def at(hour, minute=0, day=0):
    return DAY + timedelta(days=day, hours=hour, minutes=minute)


def device(now, hopper=CAPACITY_G, offset=0, version="v1"):
    d = FeederDevice(hopper)
    d.sync({"schedule": {"version": version, "meals": MEALS, "utc_offset_min": offset}}, now)
    return d


def kinds(d):
    return [e["type"] for e in d.events]


class DeviceTest(unittest.TestCase):
    def test_gives_each_meal_once(self):
        d = device(at(7))
        for minute in range(0, 14 * 60, 5):
            d.tick(at(7) + timedelta(minutes=minute))
        self.assertEqual(kinds(d), ["schedule"] + ["dispensed"] * 3)
        self.assertAlmostEqual(d.hopper_g, CAPACITY_G - 60)

    def test_passed_meals_are_not_given_late(self):
        d = device(at(15))
        d.tick(at(15, 1))
        self.assertEqual(kinds(d), ["schedule"])

    def test_catches_up_after_a_pause(self):
        d = device(at(7))
        d.tick(at(9, day=1))
        self.assertEqual(kinds(d).count("dispensed"), 4)
        self.assertAlmostEqual(d.given_g, 20)

    def test_owner_time_zone(self):
        d = device(at(2), offset=300)          # 07:00 in Kazakhstan
        d.tick(at(3))
        self.assertEqual(d.events[-1]["at"], "2026-12-24T08:00:00")

    def test_feed_now_replaces_the_next_meal(self):
        d = device(at(7))
        d.sync({"commands": [{"id": "a", "type": "feed_now"}]}, at(7, 30))
        d.sync({"commands": [{"id": "a", "type": "feed_now"}]}, at(7, 31))   # the same command again
        d.tick(at(21))
        self.assertEqual(kinds(d).count("dispensed"), 3)
        self.assertAlmostEqual(d.given_g, 60)

    def test_feed_now_never_exceeds_the_daily_norm(self):
        d = device(at(21))
        for i in range(5):
            d.sync({"commands": [{"id": str(i), "type": "feed_now"}]}, at(21, i))
        self.assertEqual(kinds(d).count("dispensed"), 3)
        self.assertEqual(kinds(d).count("limit"), 2)

    def test_new_schedule_does_not_feed_twice(self):
        d = device(at(7))
        d.tick(at(20, 1))
        later = [{"time": "21:00", "grams": 30.0}, {"time": "22:00", "grams": 30.0}]
        d.sync({"schedule": {"version": "v2", "meals": later, "utc_offset_min": 0}}, at(20, 30))
        d.tick(at(23))
        self.assertAlmostEqual(d.given_g, 60)

    def test_low_and_empty_hopper(self):
        d = device(at(7), hopper=130)
        d.tick(at(9, day=2))
        self.assertEqual(kinds(d).count("low"), 1)
        self.assertIn("empty", kinds(d))
        self.assertAlmostEqual(d.hopper_g, 0)
        d.sync({"commands": [{"id": "r", "type": "refill"}]}, at(10, day=2))
        self.assertEqual(d.hopper_g, CAPACITY_G)


class HubTest(unittest.TestCase):
    schedule = {"food_id": "KZ001", "food": "x", "meals": MEALS, "utc_offset_min": 300}

    def test_builtin_device_answers_at_once(self):
        s = FeederHub().set_schedule("abc123", self.schedule)
        self.assertTrue(s["online"] and s["synced"] and s["builtin"])

    def test_feeders_are_separate(self):
        hub = FeederHub()
        hub.set_schedule("one-1", self.schedule)
        self.assertIsNone(hub.status("two-2")["schedule"])

    def test_separate_device_takes_over(self):
        hub, d, now = FeederHub(), FeederDevice(), at(7)
        hub.set_schedule("abc123", self.schedule)
        desired = hub.desired("abc123")
        self.assertFalse(hub.status("abc123")["synced"])
        d.sync(desired, now)
        report = d.report(now)
        hub.accept("abc123", report)
        hub.accept("abc123", report)               # the same delivery twice
        s = hub.status("abc123")
        self.assertTrue(s["online"] and s["synced"])
        self.assertFalse(s["builtin"])
        self.assertEqual(len(s["events"]), 1)

    def test_restarted_server_gets_the_schedule_back(self):
        d = device(at(7))
        hub = FeederHub()
        hub.accept("abc123", d.report(at(7)))
        self.assertEqual(hub.status("abc123")["schedule"]["version"], "v1")

    def test_refill_comes_after_the_meal_that_was_due(self):
        d = device(at(7))
        d.sync({"commands": [{"id": "r", "type": "refill"}]}, at(8, 1))
        self.assertEqual(kinds(d), ["schedule", "dispensed", "refill"])

    def test_command_waits_for_the_device(self):
        hub, d = FeederHub(), FeederDevice()
        hub.desired("abc123")
        self.assertEqual(hub.command("abc123", "refill")["pending_commands"], 1)
        d.sync(hub.desired("abc123"), at(7))
        hub.accept("abc123", d.report(at(7)))
        self.assertEqual(hub.status("abc123")["pending_commands"], 0)


if __name__ == "__main__":
    unittest.main()
