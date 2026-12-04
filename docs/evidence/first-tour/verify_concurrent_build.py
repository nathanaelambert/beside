"""Race two real Expo Web clients against a disposable loopback API and PostgreSQL."""
import asyncio
import json
import os
import re
import secrets
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.async_api import async_playwright, expect

WEB = "http://127.0.0.1:" + str(int(os.getenv("BESIDE_QA_WEB_PORT", "8126")))
API = "http://127.0.0.1:" + str(int(os.getenv("BESIDE_QA_API_PORT", "3118"))) + "/api/v1"


def request(path, token=None, body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    data = None if body is None else json.dumps(body).encode()
    with urlopen(Request(API + path, data=data, headers=headers), timeout=20) as response:
        return json.load(response)


def register(name, **extra):
    return request("/auth/register", body=dict(name=name, email=uuid4().hex + "@example.invalid",
                   password=secrets.token_urlsafe(24), **extra))


async def main(film=None):
    alex = register("Alex")
    island = request("/homebases", alex["token"])[0]
    blair = register("Blair", inviteCode=island["inviteCode"])
    path = "/homebases/" + island["id"] + "/garden"
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv("QA_CHROME"),
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                  "--disable-renderer-backgrounding", "--disable-background-timer-throttling"])
        async def enter(player):
            ctx = await browser.new_context(locale="en-US", viewport={"width": 520, "height": 820})
            await ctx.add_init_script("if(location.origin===" + json.dumps(WEB)
                + ")localStorage.setItem('beside.session-token'," + json.dumps(player["token"]) + ")")
            page = await ctx.new_page()
            page.set_default_timeout(35000)
            await page.goto(WEB + "/home")
            return page

        a, b = await asyncio.gather(enter(alex), enter(blair))
        await a.get_by_test_id("tour-world-target").click()
        await a.get_by_test_id("tour-start").click()
        await a.get_by_test_id("tour-visit").click()
        await b.get_by_test_id("tour-visit").click()
        build = a.get_by_test_id("tour-build")
        await expect(build).to_be_visible(timeout=35000)
        before = [request(path, p["token"]) for p in (alex, blair)]
        tour = before[0]["firstTour"]
        assert tour["points"] == 10 and tour["visits"] == tour["required"] == 2
        reward = tour["rewardId"]
        url = API + path + "/rewards/" + reward
        if film: await film.start(a, b)
        await b.get_by_role("button", name=re.compile("Delivery crate")).press("Enter")
        await b.get_by_test_id("homebase-place-reward").click()
        await b.get_by_test_id("suggest-reward-spot").click()

        # Hold both genuine writes until both players have pressed. No mock responses
        # and no rewriting of request bodies, coordinates or player identity.
        pending = {}
        ready = asyncio.Event()
        def barrier(index):
            async def wait_for_peer(route):
                body = route.request.post_data_json
                if route.request.method == "PUT" and body.get("onlyIfUnplaced"):
                    pending[index] = (body["x"], body["y"])
                    if len(pending) == 2:
                        ready.set()
                    await asyncio.wait_for(ready.wait(), timeout=20)
                await route.continue_()
            return wait_for_peer
        for i, page in enumerate((a, b)):
            await page.route(url, barrier(i))
        def cottage(garden):
            matches = [r for r in garden["rewards"] if r["rewardId"] == reward]
            assert len(matches) == 1 and matches[0]["itemId"] == "cozy-cottage"
            return matches[0]
        async def submit(page, control):
            async with page.expect_response(lambda r: r.url == url and r.request.method == "PUT") as response:
                await control.click()
            reply = await response.value
            assert reply.status == 200
            return cottage(await reply.json())

        if film: await film.hold()
        first, second = await asyncio.gather(submit(a, build),
            submit(b, b.get_by_test_id("confirm-reward-placement")))
        assert pending[0] != pending[1] and first == second
        builders = [alex["user"]["id"], blair["user"]["id"]]
        winner = builders.index(first["placedByUserId"])
        assert (first["x"], first["y"]) == pending[winner]
        assert first["buildReadyAt"]
        for page in (a, b):
            await page.unroute(url)
        await expect(build).to_have_count(0)
        if film: await film.hold()
        # The crate confirmation opens the real cottage's detail; move it deliberately.
        await b.get_by_test_id("homebase-move-reward").click()
        await b.get_by_test_id("suggest-reward-spot").click()
        # Cycle again if the first suggestion is the winning tile.
        moved = await submit(b, b.get_by_test_id("confirm-reward-placement"))
        if (moved["x"], moved["y"]) == pending[winner]:
            await b.get_by_test_id("homebase-move-reward").click()
            await b.get_by_test_id("suggest-reward-spot").click()
            await b.get_by_test_id("suggest-reward-spot").click()
            moved = await submit(b, b.get_by_test_id("confirm-reward-placement"))
        assert (moved["x"], moved["y"]) != pending[winner]
        assert moved["placedByUserId"] == blair["user"]["id"] and moved["buildReadyAt"] == first["buildReadyAt"]
        for original, player in zip(before, (alex, blair)):
            final = request(path, player["token"])
            assert cottage(final) == moved
            assert final["firstTour"] == original["firstTour"] and final["introReward"] == original["introReward"]
        print("PASS: two different build tiles", pending, "->", pending[winner],
              "; intentional move ->", (moved["x"], moved["y"]), "; one cottage, ten team points.")
        if film: await film.stop()
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
