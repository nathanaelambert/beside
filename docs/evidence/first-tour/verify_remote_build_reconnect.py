"""Alex builds while Blair is offline. Blair must catch up without a tap or reload."""
import asyncio
import json
import os

from playwright.async_api import async_playwright, expect

from verify_concurrent_build import API, WEB, register, request
from verify_disconnect_before_build import garden
from verify_logout_during_build import completed_ui


async def main(film=None):
    alex = register("Alex")
    island, = request("/homebases", alex["token"])
    blair = register("Blair", inviteCode=island["inviteCode"])
    garden_url = API + "/homebases/" + island["id"] + "/garden"

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv("QA_CHROME"),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                  "--disable-renderer-backgrounding", "--disable-background-timer-throttling"])

        async def enter(player, locale):
            ctx = await browser.new_context(locale=locale, viewport={"width": 520, "height": 820})
            await ctx.add_init_script("if(location.origin===" + json.dumps(WEB) +
                                     ")localStorage.setItem('beside.session-token'," +
                                     json.dumps(player["token"]) + ")")
            page = await ctx.new_page()
            page.set_default_timeout(35000)
            await page.goto(WEB + "/home")
            return page

        a, b = await asyncio.gather(enter(alex, "en-US"), enter(blair, "en-US" if film else "es-ES"))
        await a.get_by_test_id("tour-world-target").click()
        await a.get_by_test_id("tour-start").click()
        await a.get_by_test_id("tour-visit").click()
        await b.get_by_test_id("tour-visit").click()
        for page in (a, b):
            await expect(page.get_by_test_id("tour-build")).to_be_enabled(timeout=35000)

        origins = await asyncio.gather(*(p.evaluate("performance.timeOrigin") for p in (a, b)))
        before = await asyncio.gather(garden(a, garden_url), garden(b, garden_url))
        reward = before[0]["firstTour"]["rewardId"]
        url = garden_url + "/rewards/" + reward
        assert all(not g["rewards"] and g["firstTour"]["points"] == 10 and
                   [r["id"] for r in g["unplacedRewards"]] == [reward] for g in before)

        def build(req):
            return req.method == "PUT" and req.url == url

        writes = []
        for name, page in (("Alex", a), ("Blair", b)):
            page.on("request", lambda req, name=name: writes.append(name) if build(req) else None)

        if film: await film.start(a, b)
        await b.context.set_offline(True)
        build_button = b.get_by_test_id("tour-build")
        await expect(build_button).to_be_disabled()
        await expect(build_button).to_have_text("Build · Offline" if film else "Construir · Sin conexión")
        assert not await b.evaluate("navigator.onLine")
        await b.evaluate("""() => {
          const cta='[data-testid="tour-build"]', glove='[data-testid="tour-world-target"],[data-testid="tour-world-spotlight"]';
          const audit=window.__buildAudit={enabled:0, glove:0};
          const check=() => {
            if (document.querySelector(cta + ':not([aria-disabled="true"]):not(:disabled)')) audit.enabled++;
            if (document.querySelector(glove)) audit.glove++;
          };
          check();
          new MutationObserver(check).observe(document.body, {subtree:true,childList:true,attributes:true});
        }""")
        # Verify the outage through Blair's own browser, not the test runner's network.
        unreachable = await b.evaluate("""async url => {
          try { await fetch(url, {cache:'no-store'}); return false }
          catch { return true }
        }""", WEB + "/index.html")
        assert unreachable and await a.evaluate("navigator.onLine")
        if film: await film.hold()
        async with a.expect_response(lambda r: build(r.request)) as saved:
            await a.get_by_test_id("tour-build").click()
        res = await saved.value
        assert res.status == 200
        cottage, = (await res.json())["rewards"]
        coords = (cottage["x"], cottage["y"])
        assert coords == tuple(res.request.post_data_json[k] for k in ("x", "y"))
        assert cottage["placedByUserId"] == alex["user"]["id"]
        assert cottage["itemId"] == "cozy-cottage" and cottage["rewardId"] == reward
        await completed_ui(a)
        if film: await film.hold()
        # Hold Blair's genuine garden response. An online event or a fresh SSE
        # heartbeat alone must not unlock the stale action.
        received, release = asyncio.Event(), asyncio.Event()

        async def slow_garden(route):
            res = await route.fetch(max_retries=0)
            assert res.status == 200 and (await res.json())["rewards"] == [cottage]
            received.set()
            await asyncio.wait_for(release.wait(), timeout=45)
            await route.fulfill(response=res)

        await b.route(garden_url, slow_garden)
        try:
            async with b.expect_response(lambda r: r.url == garden_url and r.status == 200) as fresh:
                await b.context.set_offline(False)
                await asyncio.wait_for(received.wait(), timeout=35)
                await expect(build_button).to_have_text("Syncing…" if film else "Sincronizando…")
                await expect(build_button).to_be_disabled()
                await expect(b.get_by_test_id("tour-world-target")).to_have_count(0)
                if film: await film.hold()
                release.set()
            view = await (await fresh.value).json()
            assert view["rewards"] == [cottage] and view["firstTour"]["points"] == 10
        finally:
            release.set()
            await b.unroute(garden_url, slow_garden)
        card = b.get_by_test_id("first-island-tour")
        await expect(card).to_contain_text("Your first cottage" if film else "Su primera casa")
        await expect(card).to_contain_text("10 points for the island" if film else "10 puntos para la isla")
        await expect(build_button).to_have_count(0)
        await expect(b.get_by_test_id("tour-world-spotlight")).to_have_count(0)
        for previous, current in zip(before, await asyncio.gather(garden(a, garden_url), garden(b, garden_url))):
            assert current["rewards"] == [cottage] and not current["unplacedRewards"]
            assert current["introReward"] == previous["introReward"] and current["firstTour"] == previous["firstTour"]
        await b.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        assert await b.evaluate("window.__buildAudit") == {"enabled": 0, "glove": 0}
        assert writes == ["Alex"]
        assert origins == await asyncio.gather(*(p.evaluate("performance.timeOrigin") for p in (a, b)))
        print(f"PASS: Alex placed one cottage at {coords} while Blair was offline. "
              "Blair fetched the same placement on reconnect without building or reloading; "
              "Build stayed disabled while offline and syncing; no reactivation or glove. "
              "Both gardens: 10 team points; personal bonuses unchanged.")
        if film: await film.stop()
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
