"""Capture existing two-player acceptance tests, including their original assertions.

Run against a disposable loopback Expo/API stack, never against live accounts.
Auth and profile entry are deliberately cut out of the logout film.
"""
import argparse
import asyncio

from record_parallel_guests import triptych
from record_player_routes import deliver
import verify_concurrent_build
import verify_disconnect_before_build
import verify_logout_during_build
import verify_remote_build_reconnect

CASES = {
    "concurrent-build": verify_concurrent_build,
    "logout-during-build": verify_logout_during_build,
    "offline-before-build": verify_disconnect_before_build,
    "remote-build-reconnect": verify_remote_build_reconnect,
}


class Film:
    def __init__(self, name):
        self.name = name
        self.scenes = []
        self.capture = None

    async def start(self, alex, blair):
        gate = asyncio.Event()
        self.gate = gate
        self.capture = asyncio.create_task(triptych(
            (alex, blair), f"{self.name}-{len(self.scenes)}", gate.wait,
            labels=("Alex  /  Host", "Blair  /  Teammate"),
        ))
        await self.hold()

    async def hold(self):
        # Leave enough real time to read the actual UI at this checkpoint.
        await asyncio.sleep(2.2)

    async def stop(self):
        await self.hold()
        self.gate.set()
        self.scenes.append(await self.capture)
        self.capture = None


async def run(names):
    for name in names:
        film = Film(name)
        try:
            await CASES[name].main(film)
        finally:
            if film.capture:
                film.gate.set()
                await asyncio.gather(film.capture, return_exceptions=True)
        deliver("Beside-" + name + "-EN-silent.mp4", film.scenes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cases", nargs="*", metavar="CASE")
    args = parser.parse_args()
    if set(args.cases) - CASES.keys():
        parser.error("Available cases: " + ", ".join(CASES))
    asyncio.run(run(args.cases or CASES))
