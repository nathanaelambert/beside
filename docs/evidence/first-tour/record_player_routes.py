"""Two silent, player-only cuts recorded against the real local Expo/API playtest.

No titles, pointer overlays or synthetic game frames. Cross-dissolve only at
time jumps (account setup and cottage construction are deliberately off-camera).
"""
import json
import os
import re
import secrets
import subprocess
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import imageio_ffmpeg
from playwright.sync_api import expect, sync_playwright
from verify import ORIGIN, OUT, request
from verify_spotlight import verify_silent

FPS = 20
FF = imageio_ffmpeg.get_ffmpeg_exe()
TMP = Path(".expo/qa/route-films")
TMP.mkdir(parents=True, exist_ok=True)


def shot(page, name, seconds, actions=(), privacy_masks=()):
    """Capture the visible page at wall-clock speed; timestamps are in seconds."""
    path = TMP / (name + ".mp4")
    cmd = [FF, "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", str(FPS),
           "-i", "-", "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast",
           "-pix_fmt", "yuv420p", str(path)]
    remaining = list(actions)
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        start, written = time.monotonic(), 0
        try:
            while written < round(seconds * FPS):
                elapsed = time.monotonic() - start
                while remaining and elapsed >= remaining[0][0]:
                    remaining.pop(0)[1]()
                jpeg = page.screenshot(type="jpeg", quality=95, mask=list(privacy_masks), mask_color="#bdcabb")
                stop = min(round(seconds * FPS), int((time.monotonic() - start) * FPS))
                if stop > written:
                    proc.stdin.write(jpeg * (stop - written))
                    written = stop
        finally:
            proc.stdin.close()
        assert proc.wait() == 0 and not remaining
    return path, seconds


def deliver(name, scenes):
    args = [FF, "-v", "error", "-y"]
    for path, _ in scenes:
        args.extend(["-i", str(path)])
    chain = []
    stream, length = "0:v", scenes[0][1]
    for i, (_, duration) in enumerate(scenes[1:], 1):
        chain.append(f"[{stream}][{i}:v]xfade=duration=0.3:offset={length-0.3:.2f}[v{i}]")
        stream, length = f"v{i}", length + duration - 0.3
    args += (["-filter_complex", ";".join(chain), "-map", f"[{stream}]"]
             if chain else ["-map", "0:v:0"])
    temp = TMP / name
    subprocess.run(args + ["-an", "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p",
                           "-movflags", "+faststart", str(temp)], check=True)
    verify_silent(FF, temp)
    temp.replace(OUT / name)
    print(f"PASS: {name}, {length:.1f} s, no audio stream", flush=True)


def run():
    email = lambda: uuid.uuid4().hex + "@example.invalid"
    host = request("/auth/register", body={"name": "Alex", "email": email(), "password": secrets.token_urlsafe(18)})
    token = host["token"]
    island = request("/homebases", token)[0]
    garden = lambda: request("/homebases/" + island["id"] + "/garden", token)
    btn = lambda pg, key: pg.get_by_test_id("tour-" + key)
    world_tap = lambda pg: btn(pg, "world-target").click()
    def visible(pg, key):
        expect(btn(pg, key)).to_be_visible(timeout=45000)

    with sync_playwright() as pw:
        opt = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                        "--disable-renderer-backgrounding", "--disable-background-timer-throttling"]}
        if os.getenv("QA_CHROME"):
            opt["executable_path"] = os.environ["QA_CHROME"]
        browser = pw.chromium.launch(**opt)
        def player(t=None):
            ctx = browser.new_context(viewport={"width": 440, "height": 740},
                                      device_scale_factor=1.5, locale="en-US", reduced_motion="no-preference")
            if t:
                ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN)
                                    + ")localStorage.setItem('beside.session-token'," + json.dumps(t) + ")")
            return ctx.new_page()
        a, b = player(token), player()
        a.goto(ORIGIN + "/home")
        visible(a, "plant")
        assert not garden()["oak"]
        solo = shot(a, "plant-oak", 8, [(3.6, lambda: world_tap(a))])
        visible(a, "invite")
        assert garden()["oak"] and garden()["firstTour"]["points"] == 0
        deliver("Beside-solo-island-EN-silent.mp4", [solo])

        # Read the real invitation, but never include its link or QR code in a frame.
        btn(a, "invite").click()
        world_tap(a)
        url = a.get_by_text(re.compile(r"^http://127\.0\.0\.1:8126/join/")).inner_text()
        assert url == ORIGIN + "/join/" + island["inviteCode"]
        a.get_by_role("button", name="Close", exact=True).click()
        b.goto(url)
        field = b.get_by_test_id("guest-join-name")
        expect(field).to_be_visible()
        expect(b.get_by_test_id("guest-join-code")).to_have_count(0)
        entry = shot(b, "admission", 3, [(1.1, lambda: field.fill("Jamie"))])
        b.get_by_test_id("guest-join-submit").click()
        visible(b, "inspect")
        inspect = shot(b, "explore-oak", 6.5, [(3.5, lambda: world_tap(b))])
        expect(b.get_by_role("button", name="Close details")).to_be_visible()
        assert garden()["firstTour"]["points"] == 0
        b.get_by_role("button", name="Close details").click()
        btn(b, "account").click()
        b.get_by_test_id("upgrade-email").fill(email())
        b.get_by_test_id("upgrade-password").fill(secrets.token_urlsafe(18))
        b.get_by_test_id("upgrade-submit").click()
        visible(b, "start")
        visible(a, "start")
        initial_document = b.evaluate("performance.timeOrigin")
        def contribute():
            visible(b, "visit")
            world_tap(b)
            expect(btn(b, "world-target")).to_have_count(0)
        def finish_elsewhere():
            assert garden()["firstTour"]["visits"] == 1
            world_tap(a)
        def build():
            visible(b, "build")
            assert garden()["firstTour"]["points"] == 10
            btn(b, "build").click()
        team = shot(b, "live-milestone", 14, [
            (2.1, lambda: world_tap(a)), (5.1, contribute), (8.1, finish_elsewhere), (11.3, build)])
        expect(b.get_by_test_id("first-island-tour")).to_contain_text("Your first cottage")
        snapshot = garden()
        assert snapshot["firstTour"]["visits"] == 2 and snapshot["firstTour"]["points"] == 10
        cottage, = [r for r in snapshot["rewards"] if r["rewardId"] == snapshot["firstTour"]["rewardId"]]
        if cottage.get("buildReadyAt"):
            ready = datetime.fromisoformat(cottage["buildReadyAt"].replace("Z", "+00:00"))
            time.sleep(max(0, (ready - datetime.now(timezone.utc)).total_seconds() + 0.5))
        end = shot(b, "finished-island", 3.5)
        assert b.evaluate("performance.timeOrigin") == initial_document
        deliver("Beside-invited-island-EN-silent.mp4", [entry, inspect, team, end])
        browser.close()


if __name__ == "__main__":
    run()
