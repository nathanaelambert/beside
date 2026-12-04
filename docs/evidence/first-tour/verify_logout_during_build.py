"""Leave after the server commits a tour build, before its HTTP reply reaches Blair."""
import asyncio
import os
import secrets
from urllib.error import HTTPError
from uuid import uuid4

from playwright.async_api import async_playwright, expect

from verify_concurrent_build import API, WEB, request


async def login(page, credentials):
    await page.get_by_test_id("login-email").fill(credentials["email"])
    await page.get_by_test_id("login-password").fill(credentials["password"])
    async with page.expect_response(lambda r: r.url == API + "/auth/login" and r.status == 200) as logged_in:
        await page.get_by_test_id("login-button").click()
    return await (await logged_in.value).json()


async def completed_ui(page):
    card = page.get_by_test_id("first-island-tour")
    await expect(card).to_contain_text("Your first cottage", timeout=35000)
    await expect(card).to_contain_text("10 points for the island")
    for test_id in ("tour-build", "tour-world-target", "tour-world-spotlight"):
        await expect(page.get_by_test_id(test_id)).to_have_count(0)


async def main(film=None):
    def credentials():
        return {"email": uuid4().hex + "@example.invalid", "password": secrets.token_urlsafe(24)}
    ca, cb = credentials(), credentials()
    host = request("/auth/register", body={"name": "Alex", **ca})
    island = request("/homebases", host["token"])[0]
    guest = request("/auth/register", body={"name": "Blair", **cb, "inviteCode": island["inviteCode"]})
    path = "/homebases/" + island["id"] + "/garden"

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv("QA_CHROME"),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                  "--disable-renderer-backgrounding", "--disable-background-timer-throttling"])
        async def player(creds):
            ctx = await browser.new_context(locale="en-US", viewport={"width": 520, "height": 820})
            page = await ctx.new_page()
            page.set_default_timeout(35000)
            await page.goto(WEB)
            return page, await login(page, creds)

        (a, alex), (b, blair) = await asyncio.gather(player(ca), player(cb))
        # Registration is setup only: don't leave an unseen session for either player.
        for ctx, signup in ((a.context, host), (b.context, guest)):
            res = await ctx.request.post(API + "/auth/logout",
                                         headers={"Authorization": "Bearer " + signup["token"]})
            assert res.status == 204 and await res.body() == b""
        await a.get_by_test_id("tour-world-target").click()
        await a.get_by_test_id("tour-start").click()
        await a.get_by_test_id("tour-visit").click()
        await b.get_by_test_id("tour-visit").click()
        build = b.get_by_test_id("tour-build")
        await expect(build).to_be_visible(timeout=35000)
        before = [request(path, s["token"]) for s in (alex, blair)]
        reward = before[0]["firstTour"]["rewardId"]
        url = API + path + "/rewards/" + reward
        assert all(g["firstTour"]["points"] == 10 and not g["rewards"] for g in before)
        alex_document = await a.evaluate("performance.timeOrigin")
        committed, release = asyncio.Event(), asyncio.Event()
        replies, submitted, delivered = [], [], []
        def matches(response):
            return response.url == url and response.request.method == "PUT"
        for page in (a, b):
            page.on("request", lambda req: submitted.append(req.post_data_json)
                    if req.url == url and req.method == "PUT" else None)
        b.on("response", lambda res: delivered.append(res.status) if matches(res) else None)

        # Capture the actual garden snapshots consumed by the two game clients,
        # not just a subsequent query to the database or a matching card title.
        def watch_placed_garden(page):
            result = asyncio.get_running_loop().create_future()

            async def inspect(res):
                if res.url == API + path and res.request.method == "GET" and res.status == 200:
                    garden = await res.json()
                    if not result.done() and any(r["rewardId"] == reward for r in garden["rewards"]):
                        result.set_result(garden)

            page.on("response", inspect)
            return result

        alex_view = watch_placed_garden(a)

        async def hold_reply(route):
            if route.request.method != "PUT":
                return await route.continue_()
            # Forward once to the real API. Retain the actual reply, not the write.
            response = await route.fetch(max_retries=0)
            assert response.status == 200, "Server did not accept the build"
            replies.append(await response.json())
            committed.set()
            await asyncio.wait_for(release.wait(), 90)
            await route.fulfill(response=response)

        if film: await film.start(a, b)
        await b.route(url, hold_reply)
        try:
            await build.click()
            await asyncio.wait_for(committed.wait(), 35)
            if film: await film.stop()
            await b.get_by_role("button", name="Your avatar").press("Enter")
            async with b.expect_response(lambda r: r.url == API + "/auth/logout" and r.status == 204):
                await b.get_by_test_id("homebase-logout").click()
            await expect(b.get_by_test_id("login-email")).to_be_visible()
            assert not delivered, "A build reply reached Blair before logout"
            try:
                request(path, blair["token"])
            except HTTPError as error:
                assert error.code == 401
            else:
                raise AssertionError("The logged-out session can still read the garden")
            await completed_ui(a)
            if film: await film.start(a, b)
            # Detect even a transient return of a world glove or Build CTA while re-entering.
            await b.evaluate("""() => {
              const sel = ['tour-build','tour-world-target','tour-world-spotlight']
                .map(id => '[data-testid="' + id + '"]').join(',');
              window.__tourRecurrences = 0;
              new MutationObserver(records => {
                for (const r of records) for (const n of r.addedNodes)
                  if (n.nodeType === 1 && (n.matches(sel) || n.querySelector(sel))) window.__tourRecurrences++;
              }).observe(document.body, {subtree:true, childList:true});
            }""")
            blair_view = watch_placed_garden(b)
            if film: await film.stop()
            returned = await login(b, cb)
            assert returned["user"]["id"] == guest["user"]["id"] == blair["user"]["id"]
            assert returned["token"] != blair["token"]
            await completed_ui(b)
            if film: await film.start(a, b)
            assert not delivered, "The new session saw the original reply before reading the garden"
            async with b.expect_response(matches) as late:
                release.set()
            assert await (await late.value).json() == replies[0]
        finally:
            release.set()

        await asyncio.gather(completed_ui(a), completed_ui(b))
        assert await b.evaluate("window.__tourRecurrences") == 0
        assert delivered == [200] and len(replies) == len(submitted) == 1
        assert submitted[0]["onlyIfUnplaced"] is True
        assert await a.evaluate("performance.timeOrigin") == alex_document and a.url.startswith(WEB)
        expected, = replies[0]["rewards"]
        assert expected["rewardId"] == reward and expected["itemId"] == "cozy-cottage"
        assert expected["placedByUserId"] == blair["user"]["id"]
        assert all(expected[k] == submitted[0][k] for k in ("x", "y"))
        for view in await asyncio.wait_for(asyncio.gather(alex_view, blair_view), timeout=20):
            assert view["rewards"] == [expected] and view["firstTour"]["points"] == 10
        for original, session in zip(before, (alex, returned)):
            final = request(path, session["token"])
            assert final["rewards"] == [expected]
            assert final["firstTour"] == original["firstTour"] and final["introReward"] == original["introReward"]
        print(f"PASS: withheld build HTTP 200; Blair logout HTTP 204, old session HTTP 401; "
              f"same-account login before release; Alex stayed on the island. "
              f"One PUT, one cottage at ({expected['x']}, {expected['y']}), 10 island points; "
              "no repeated glove or Build CTA.")
        if film: await film.stop()
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
