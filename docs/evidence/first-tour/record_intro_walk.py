"""Verify the personal bonus and film both roles on the actual loopback game."""
import json
import os
import secrets
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError

from playwright.sync_api import expect, sync_playwright
from record_player_routes import shot, deliver
from verify import request, ORIGIN


def register(name):
    return request("/auth/register", body={"name": name, "email": uuid.uuid4().hex + "@example.invalid",
                                          "password": secrets.token_urlsafe(18)})["token"]


def run():
    host = register("Alex")
    island = request("/homebases", host)[0]
    path = "/homebases/" + island["id"] + "/garden"
    def garden(token):
        return request(path, token)

    def claim(token, point):
        return request(path + "/intro-walk", token, point, method="PUT")

    unpaid = {"points": 10, "earned": False}
    paid = {"points": 10, "earned": True}
    assert garden(host)["introReward"] == unpaid
    try:
        claim(host, {"x": 48, "y": 48})
        raise AssertionError("welcome bonus before planting")
    except HTTPError as err:
        assert err.code == 409, err.code
    with sync_playwright() as pw:
        opts = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
        if os.getenv("QA_CHROME"):
            opts["executable_path"] = os.environ["QA_CHROME"]
        browser = pw.chromium.launch(**opts)

        def player(token=None):
            ctx = browser.new_context(viewport={"width": 440, "height": 740}, device_scale_factor=1.5,
                                      locale="en-US", reduced_motion="no-preference")
            if token:
                ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN)
                                    + ")localStorage.setItem('beside.session-token'," + json.dumps(token) + ")")
            return ctx.new_page()

        def film(page, token, role, opening):
            target = page.get_by_test_id("tour-world-target")
            learn = page.get_by_test_id("tour-learn-walk")
            move = page.get_by_role("button", name="Move here", exact=True)
            claims = []
            page.on("request", lambda req: claims.append(req.post_data_json)
                    if req.url.endswith("/intro-walk") and req.method == "PUT" else None)
            expect(learn).to_be_visible(timeout=15000)
            assert garden(token)["introReward"] == unpaid
            choose = shot(page, role + "-walk-choice", 3.8, [(1.7, learn.click)])
            expect(target).to_have_accessible_name("Tap the grass")
            def walk():
                expect(move).to_be_visible()
                assert not claims
                move.click()
            walk_clip = shot(page, role + "-walk-arrival", 7.5, [(1.2, target.click), (3.4, walk)])
            expect(page.get_by_text("Welcome bonus · 10 personal points", exact=True)).to_be_visible(timeout=15000)
            assert len(claims) == 1 and garden(token)["introReward"] == paid
            assert garden(host)["firstTour"]["points"] == 0
            with ThreadPoolExecutor(max_workers=2) as pool:
                assert all(r["introReward"] == paid for r in pool.map(lambda _: claim(token, claims[0]), range(2)))
            deliver("Beside-" + role + "-welcome-walk-EN-silent.mp4", [opening, choose, walk_clip])
            return claims[0]

        a = player(host)
        a.goto(ORIGIN + "/home")
        target = a.get_by_test_id("tour-world-target")
        expect(target).to_have_accessible_name("Plant here", timeout=45000)
        opening = shot(a, "welcome-plant", 4.5, [(2.0, target.click)])
        destination = film(a, host, "solo", opening)
        b = player()
        b.goto(ORIGIN + "/join/" + island["inviteCode"])
        b.get_by_test_id("guest-join-name").fill("Jamie")
        b.get_by_test_id("guest-join-submit").click()
        target = b.get_by_test_id("tour-world-target")
        expect(b.get_by_test_id("tour-inspect")).to_be_visible(timeout=45000)
        guest = b.evaluate("localStorage.getItem('beside.session-token')")
        assert garden(guest)["introReward"] == unpaid
        guest_open = shot(b, "welcome-inspection", 5.8, [(1.4, target.click),
                         (3.6, b.get_by_role("button", name="Close details").click)])
        film(b, guest, "invited", guest_open)
        request("/auth/upgrade", guest, {"email": uuid.uuid4().hex + "@example.invalid",
                                         "password": secrets.token_urlsafe(18)})
        assert garden(guest)["introReward"] == paid

        other = register("Riley")
        other_island = request("/homebases", other)[0]
        try:
            claim(other, destination)
            raise AssertionError("nonmember could claim")
        except HTTPError as err:
            assert err.code in (403, 404), err.code
        request("/homebases/join", host, {"inviteCode": other_island["inviteCode"]})
        assert request("/homebases/" + other_island["id"] + "/garden", host)["introReward"] == paid
        print("PASS: solo and invited earn separately, retries and island changes do not re-award; island score unchanged.")
        browser.close()


if __name__ == "__main__":
    run()
