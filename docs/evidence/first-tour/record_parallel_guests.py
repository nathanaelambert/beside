"""Three live sessions, one island, side by side. No replayed actions or mock responses."""
import asyncio
import io
import json
import os
import re
import secrets
import subprocess
import time
import uuid
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright, expect

from record_intro_walk import register
from record_player_routes import deliver, FF, FPS, TMP
from verify import ORIGIN, request


async def triptych(pages, name, play, labels=("Alex  /  Host", "Jamie  /  Guest 1", "Riley  /  Guest 2")):
    # Grab the three current viewports concurrently on the same monotonic timeline.
    path = TMP / ("three-live-" + name + ".mp4")
    proc = subprocess.Popen([FF, "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg",
                             "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264", "-threads", "4",
                             "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", str(path)],
                            stdin=subprocess.PIPE)
    font = ImageFont.truetype(str(Path(os.environ["WINDIR"]) / "Fonts" / "segoeuib.ttf"), 24)
    started, frames = time.monotonic(), 0
    task = asyncio.create_task(play())
    try:
        while not task.done() or frames == 0:
            captures = await asyncio.gather(*(p.screenshot(type="jpeg", quality=94, timeout=12000) for p in pages))
            panels = [Image.open(io.BytesIO(data)).convert("RGB") for data in captures]
            w, h = panels[0].size
            gap, head = 6, 49
            sheet = Image.new("RGB", (w * len(pages) + (len(pages) - 1) * gap, (h + head + 1) // 2 * 2), "#17332b")
            draw = ImageDraw.Draw(sheet)
            for i, (panel, label) in enumerate(zip(panels, labels, strict=True)):
                x = i * (w + gap)
                draw.text((x + 17, 7), label, font=font, fill="#fbf6e3")
                sheet.paste(panel, (x, head))
            buf = io.BytesIO()
            sheet.save(buf, format="JPEG", quality=94)
            until = max(1, int((time.monotonic() - started) * FPS))
            if until > frames:
                proc.stdin.write(buf.getvalue() * (until - frames))
                frames = until
        await task
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        proc.stdin.close()
        code = proc.wait()
    assert code == 0
    print(f"PASS: {name} ({frames / FPS:.1f}s)", flush=True)
    return path, frames / FPS


async def run():
    token = register("Alex")
    island = request("/homebases", token)[0]
    endpoint = "/homebases/" + island["id"] + "/garden"
    def garden(t=token):
        return request(endpoint, t)
    async with async_playwright() as pw:
        opts = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                         "--disable-renderer-backgrounding", "--disable-background-timer-throttling"]}
        if os.getenv("QA_CHROME"):
            opts["executable_path"] = os.environ["QA_CHROME"]
        browser = await pw.chromium.launch(**opts)
        streams = set()
        async def player(index):
            ctx = await browser.new_context(viewport={"width": 440, "height": 740}, device_scale_factor=1.25,
                                            locale="en-US", reduced_motion="no-preference")
            if index == 0:
                await ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN) +
                                          ")localStorage.setItem('beside.session-token'," + json.dumps(token) + ")")
            pg = await ctx.new_page()
            pg.set_default_timeout(18000)
            pg.on("response", lambda r: streams.add(index) if r.status == 200 and
                  r.headers.get("content-type", "").startswith("text/event-stream") else None)
            return pg
        pages = await asyncio.gather(*(player(i) for i in range(3)))
        a, j, r = pages
        by = lambda pg, key: pg.get_by_test_id(key)
        target = lambda pg: by(pg, "tour-world-target")
        await a.goto(ORIGIN + "/home")
        await expect(target(a)).to_have_accessible_name("Plant here", timeout=45000)
        await target(a).click()
        await by(a, "tour-invite").click()
        await target(a).click()
        url = await a.get_by_text(re.compile("^" + re.escape(ORIGIN + "/join/"))).inner_text()
        assert url == ORIGIN + "/join/" + island["inviteCode"]
        await a.get_by_role("button", name="Close", exact=True).click()
        for pg, nick in [(j, "Jamie"), (r, "Riley")]:
            await pg.goto(url)
            await by(pg, "guest-join-name").fill(nick)
            await expect(by(pg, "guest-join-code")).to_have_count(0)
        scenes = []
        pause = asyncio.sleep
        async def arrive():
            await pause(1.7)
            await by(j, "guest-join-submit").click()
            await expect(target(j)).to_have_accessible_name("Look at the oak", timeout=45000)
            await expect(by(r, "guest-join-submit")).to_be_visible()
            await pause(2.4)
            await by(r, "guest-join-submit").click()
            await expect(target(r)).to_have_accessible_name("Look at the oak", timeout=45000)
            await expect(target(j)).to_have_accessible_name("Look at the oak")
            await pause(2.5)
        scenes.append(await triptych(pages, "arrivals", arrive))
        tokens = await asyncio.gather(*(pg.evaluate("localStorage.getItem('beside.session-token')") for pg in (j, r)))
        assert len({token, *tokens}) == 3 and all(tokens)
        docs = await asyncio.gather(*(pg.evaluate("performance.timeOrigin") for pg in pages))
        async def inspect(pg):
            await target(pg).click()
            await pause(0.8)
            await pg.get_by_role("button", name="Close details").click()
        async def walk(pg):
            await by(pg, "tour-learn-walk").click()
            await expect(target(pg)).to_have_accessible_name("Tap the grass")
            await pause(1.4)
            await target(pg).click()
            await pause(0.8)
            await pg.get_by_role("button", name="Move here", exact=True).click()
            await expect(pg.get_by_text("Welcome bonus · 10 personal points", exact=True)).to_be_visible()
        async def personal():
            await inspect(j)
            await walk(j)
            await expect(target(r)).to_have_accessible_name("Look at the oak")
            assert garden(tokens[0])["introReward"]["earned"] and not garden(tokens[1])["introReward"]["earned"]
            await pause(2)
            await inspect(r)
            await walk(r)
            await pause(2)
        scenes.append(await triptych(pages, "personal-guides", personal))
        assert all(garden(t)["introReward"] == {"points":10, "earned":True} for t in tokens)
        assert not garden()["introReward"]["earned"] and not garden()["firstTour"]["started"]
        # Save the guest accounts off-camera; never record email, password, URL or QR.
        async def upgrade(pg):
            await by(pg, "tour-account").click()
            await by(pg, "upgrade-email").fill(uuid.uuid4().hex + "@example.invalid")
            await by(pg, "upgrade-password").fill(secrets.token_urlsafe(18))
            await by(pg, "upgrade-submit").click()
            await expect(by(pg, "tour-start")).to_be_visible(timeout=45000)
        await asyncio.gather(upgrade(j), upgrade(r))
        assert garden()["firstTour"]["eligible"] == 3
        async def card(pg, txt):
            await expect(by(pg, "first-island-tour")).to_contain_text(txt, timeout=18000)
        async def shared():
            await pause(1.8)
            await target(a).click()
            for pg in pages:
                await expect(target(pg)).to_have_accessible_name("Mark my visit")
            await pause(2.2)
            for n, pg in enumerate((j, a, r), 1):
                await target(pg).click()
                if n < 3:
                    await asyncio.gather(*(card(p, f"Oak visits · {n} of 3") for p in pages))
                    await expect(target(pg)).to_have_count(0)
                    await expect(target(r)).to_have_accessible_name("Mark my visit")
                    assert garden()["firstTour"]["points"] == 0
                else:
                    await asyncio.gather(*(card(p, "Milestone complete!") for p in pages))
                    for p in pages:
                        await expect(target(p)).to_have_count(0)
                await pause(2.4)
        scenes.append(await triptych(pages, "three-check-ins", shared))
        async def build():
            await pause(1)
            await by(r, "tour-build").click()
            await asyncio.gather(*(card(pg, "Your first cottage") for pg in pages))
            await pause(1.8)
        scenes.append(await triptych(pages, "place-cottage", build))
        state = garden()
        tour = state["firstTour"]
        assert tour["points"] == 10 and tour["visits"] == tour["required"] == 3
        logs = [l for l in request("/state",token)["logs"] if l["milestoneId"] == tour["milestoneId"] and l["isSuccess"]]
        assert len(logs) == len({l["authorUserId"] for l in logs}) == 3
        cottage, = [p for p in state["rewards"] if p["rewardId"] == tour["rewardId"]]
        assert cottage["itemId"] == "cozy-cottage"
        if cottage["buildReadyAt"]:
            date = lambda value: datetime.fromisoformat(value.replace("Z","+00:00"))
            await pause(max(0, (date(cottage["buildReadyAt"])-date(state["serverTime"])).total_seconds()) + 0.8)
            assert date(garden()["serverTime"]) >= date(cottage["buildReadyAt"])
        scenes.append(await triptych(pages, "finished-island", lambda: pause(3.5)))
        assert docs == await asyncio.gather(*(pg.evaluate("performance.timeOrigin") for pg in pages))
        assert streams == {0, 1, 2}, "Expected a successful SSE response in every player session"
        deliver("Beside-three-players-parallel-EN-silent.mp4", scenes)
        print("PASS: two independent invited tours; three live SSE clients, three authors, one cottage, no reload.")
        await browser.close()


if __name__ == "__main__":
    asyncio.run(run())
