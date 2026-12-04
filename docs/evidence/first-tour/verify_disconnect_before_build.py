"""Drop Blair's first Build before dispatch; reconnect and retry once on the same island."""
import asyncio
import json
import os

from playwright.async_api import async_playwright, expect

from verify_concurrent_build import API, WEB, register, request
from verify_logout_during_build import completed_ui


async def garden(page, url):
    # Real, uncached authenticated read through this player's own browser network.
    return await page.evaluate("""async url => {
      const res = await fetch(url, {cache: 'no-store', headers: {
        Authorization: 'Bearer ' + localStorage.getItem('beside.session-token')
      }});
      if (!res.ok) throw Error('Garden HTTP ' + res.status);
      return res.json();
    }""", url)


async def main(film=None):
    alex = register("Alex")
    island, = request("/homebases", alex["token"])
    blair = register("Blair", inviteCode=island["inviteCode"])
    url = API + "/homebases/" + island["id"] + "/garden"

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv("QA_CHROME"),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                  "--disable-renderer-backgrounding", "--disable-background-timer-throttling"])

        async def enter(session):
            ctx = await browser.new_context(locale="en-US", viewport={"width": 520, "height": 820})
            await ctx.add_init_script("if(location.origin===" + json.dumps(WEB)
                + ")localStorage.setItem('beside.session-token'," + json.dumps(session["token"]) + ")")
            page = await ctx.new_page()
            page.set_default_timeout(35000)
            await page.goto(WEB + "/home")
            return page

        a, b = await asyncio.gather(enter(alex), enter(blair))
        await a.get_by_test_id("tour-world-target").click()
        await a.get_by_test_id("tour-start").click()
        await a.get_by_test_id("tour-visit").click()
        await b.get_by_test_id("tour-visit").click()
        build = b.get_by_test_id("tour-build")
        await expect(build).to_be_enabled(timeout=35000)
        origins = await asyncio.gather(*(p.evaluate("performance.timeOrigin") for p in (a, b)))
        before = await asyncio.gather(garden(a, url), garden(b, url))
        reward = before[0]["firstTour"]["rewardId"]
        placement_url = url + "/rewards/" + reward
        assert all(not g["rewards"] and g["firstTour"]["points"] == 10 and
                   g["firstTour"]["visits"] == g["firstTour"]["required"] == 2 and
                   [r["id"] for r in g["unplacedRewards"]] == [reward] for g in before)

        def placement(event):
            return event.url == placement_url and event.method == "PUT"

        replies = []
        attempts = []
        alex_writes = []
        b.on("request", lambda req: attempts.append(req.post_data_json) if placement(req) else None)
        b.on("response", lambda res: replies.append(res.status) if placement(res.request) else None)
        a.on("request", lambda req: alex_writes.append(True) if placement(req) else None)

        async def cut_network(route):
            if not placement(route.request):
                return await route.continue_()
            # The outgoing PUT is paused at the browser, not sent to the API.
            # Take the entire context offline and fail it without ever forwarding it.
            await b.context.set_offline(True)
            await route.abort("internetdisconnected")

        if film: await film.start(a, b)
        await b.route(placement_url, cut_network)
        async with b.expect_event("requestfailed", predicate=placement) as failure:
            await build.click()
        assert "INTERNET_DISCONNECTED" in (await failure.value).failure
        await expect(b.get_by_role("alert")).to_have_text("That change wasn’t saved. Try again.")
        await expect(build).to_be_disabled()
        await expect(build).to_have_text("Build · Offline")
        assert not await b.evaluate("navigator.onLine")
        assert len(attempts) == 1 and not replies
        # Alex stays online; his view and the authoritative placement have not changed.
        await expect(a.get_by_test_id("tour-build")).to_be_visible()
        offline = await garden(a, url)
        for key in ("firstTour", "introReward", "rewards", "unplacedRewards"):
            assert offline[key] == before[0][key], key

        if film: await film.hold()
        await b.unroute(placement_url, cut_network)
        await b.context.set_offline(False)
        restored = await garden(b, url)
        for key in ("firstTour", "introReward", "rewards", "unplacedRewards"):
            assert restored[key] == before[1][key], key
        await expect(build).to_be_enabled()
        assert len(attempts) == 1, "Reconnect alone resubmitted Build"
        if film: await film.hold()
        async with b.expect_response(lambda res: placement(res.request)) as accepted:
            await build.click()
        response = await accepted.value
        assert response.status == 200
        cottage, = (await response.json())["rewards"]
        await asyncio.gather(completed_ui(a), completed_ui(b))
        assert cottage["rewardId"] == reward and cottage["itemId"] == "cozy-cottage"
        assert cottage["placedByUserId"] == blair["user"]["id"] and cottage["buildReadyAt"]
        assert len(attempts) == 2 and all(x["onlyIfUnplaced"] is True for x in attempts)
        assert (cottage["x"], cottage["y"]) == (attempts[1]["x"], attempts[1]["y"])
        assert replies == [200] and not alex_writes
        for old, final in zip(before, await asyncio.gather(garden(a, url), garden(b, url))):
            assert final["rewards"] == [cottage] and not final["unplacedRewards"]
            assert final["firstTour"] == old["firstTour"] and final["introReward"] == old["introReward"]
        assert origins == await asyncio.gather(*(p.evaluate("performance.timeOrigin") for p in (a, b)))
        print(f"PASS: Blair offline before dispatch: no house, 10 team points, retry disabled until sync. "
              f"Reconnect: no automatic build. Manual retry: HTTP 200, one shared cottage at "
              f"({cottage['x']}, {cottage['y']}), 10 team points, no personal bonus change. "
              "Two attempts, one accepted; Alex stayed online and neither page reloaded.")
        if film: await film.stop()
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
