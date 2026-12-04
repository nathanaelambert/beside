"""Two complete local playthroughs. All game mutations happen through the real UI.

Run with solo or invited. Each film has its own fresh island, live controls,
English players/UI, and only cross-dissolves between gameplay segments.
"""
import argparse
import json
import os
import re
import secrets
import time
import uuid
from datetime import datetime

from playwright.sync_api import expect, sync_playwright
from record_intro_walk import register
from record_player_routes import deliver, shot
from verify import ORIGIN, request


def capture(route):
    token = register("Alex")
    island = request("/homebases", token)[0]
    endpoint = "/homebases/" + island["id"] + "/garden"

    def garden():
        return request(endpoint, token)

    with sync_playwright() as pw:
        opts = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                         "--disable-background-timer-throttling", "--disable-renderer-backgrounding"]}
        if os.getenv("QA_CHROME"):
            opts["executable_path"] = os.environ["QA_CHROME"]
        browser = pw.chromium.launch(**opts)

        def player(session=None):
            ctx = browser.new_context(viewport={"width": 440, "height": 740}, device_scale_factor=1.5,
                                      locale="en-US", reduced_motion="no-preference")
            if session:
                ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN)
                                    + ")localStorage.setItem('beside.session-token'," + json.dumps(session) + ")")
            page = ctx.new_page()
            page.set_default_timeout(16000)
            return page

        scenes = []
        def scene(pg, name, seconds, *actions):
            print("Recording:", name, flush=True)
            scenes.append(shot(pg, "complete-" + route + "-" + name, seconds, actions))

        a = player(token)
        a.goto(ORIGIN + "/home")
        by = a.get_by_test_id
        target = by("tour-world-target")
        expect(target).to_have_accessible_name("Plant here", timeout=45000)
        assert garden()["oak"] is None
        scene(a, "oak", 5.4, (2.4, target.click))
        assert garden()["oak"] and garden()["firstTour"]["points"] == 0

        def film_walk(pg):
            pg_target = pg.get_by_test_id("tour-world-target")
            learn = pg.get_by_test_id("tour-learn-walk")
            move = pg.get_by_role("button", name="Move here", exact=True)
            expect(learn).to_be_visible()
            scene(pg, "welcome-walk", 9.0, (1.4, learn.click), (4.3, pg_target.click), (6.0, move.click))
            expect(pg.get_by_text("Welcome bonus · 10 personal points", exact=True)).to_be_visible()

        if route == "solo":
            film_walk(a)
            title = "Walk to the park after lunch"
            name = by("intro-milestone-name")
            pending = by("intro-milestone-pending")
            scene(a, "find-board", 6.4, (1.2, by("tour-learn-board").click), (4.8, target.click))
            expect(name).to_have_value("Take a walk tomorrow")
            scene(a, "pin-goal", 8.0, (1.8, lambda: name.fill(title)), (4.0, by("intro-milestone-save").click),
                  (6.9, by("bulletin-close").click))
            before = garden()
            assert before["introMilestone"]["name"] == title and not before["introMilestone"]["completed"]
            def reopen():
                a.get_by_role("button", name="Bulletin board", exact=True).press("Enter")
            def open_note():
                expect(by("intro-return-board-guide")).to_be_visible()
                pending.click()
            scene(a, "return-to-board", 6.8, (1.3, reopen), (5.0, open_note))
            finish = by("intro-complete-action")
            expect(finish).to_have_text("Mark complete")
            expect(by("intro-return-activity-guide")).to_be_visible()
            scene(a, "complete-goal", 6.7, (3.1, finish.click))
            expect(by("milestone-done")).to_contain_text("Milestone completed")
            by("activity-world-back").click()
            expect(by("first-island-tour")).to_be_visible()
            scene(a, "completed-note", 5.0, (1.0, reopen))
            expect(by("intro-milestone-completed")).to_contain_text(title)
            after = garden()
            assert after["introMilestone"] == {**before["introMilestone"], "completed": True}
            assert before["introReward"] == after["introReward"] == {"points": 10, "earned": True}
            assert before["firstTour"] == after["firstTour"] and after["firstTour"]["points"] == 0
            successes = [l for l in request("/state", token)["logs"] if
                         l["milestoneId"] == after["introMilestone"]["id"] and l["isSuccess"]]
            assert len(successes) == 1
        else:
            scene(a, "mailbox", 4.9, (1.4, by("tour-invite").click))
            expect(target).to_have_accessible_name("Tap the mailbox")
            # Open and use the actual invitation without filming QR, shareable URL or credentials.
            target.click()
            url = a.get_by_text(re.compile("^" + re.escape(ORIGIN + "/join/"))).inner_text()
            assert url == ORIGIN + "/join/" + island["inviteCode"]
            a.get_by_role("button", name="Close", exact=True).click()
            b = player()
            b.goto(url)
            guest = b.get_by_test_id
            guest_target = guest("tour-world-target")
            field = guest("guest-join-name")
            expect(field).to_be_visible()
            expect(guest("guest-join-code")).to_have_count(0)
            scene(b, "join-island", 5.4, (1.3, lambda: field.fill("Jamie")), (3.3, guest("guest-join-submit").click))
            expect(guest("tour-inspect")).to_be_visible(timeout=45000)
            scene(b, "visit-oak", 6.0, (2.1, guest_target.click),
                  (4.7, b.get_by_role("button", name="Close details").click))
            film_walk(b)
            scene(b, "save-account-choice", 3.8, (2.3, guest("tour-account").click))
            guest("upgrade-email").fill(uuid.uuid4().hex + "@example.invalid")
            guest("upgrade-password").fill(secrets.token_urlsafe(18))
            guest("upgrade-submit").click()
            expect(guest("tour-start")).to_be_visible(timeout=45000)
            expect(by("tour-start")).to_be_visible(timeout=45000)
            document = b.evaluate("performance.timeOrigin")
            scene(a, "start-team-milestone", 5.4, (2.6, target.click))
            expect(guest("tour-visit")).to_be_visible(timeout=15000)
            scene(b, "jamie-checks-in", 5.1, (2.4, guest_target.click))
            assert garden()["firstTour"]["visits"] == 1 and garden()["firstTour"]["points"] == 0
            scene(a, "alex-checks-in", 5.7, (2.5, target.click))
            expect(guest("tour-build")).to_be_visible(timeout=15000)
            scene(b, "place-cottage", 6.6, (2.2, guest("tour-build").click))
            expect(guest("first-island-tour")).to_contain_text("Your first cottage")
            result = garden()
            milestone = result["firstTour"]
            assert milestone["visits"] == milestone["required"] == 2 and milestone["points"] == 10
            contributions = {l["authorUserId"] for l in request("/state", token)["logs"] if
                             l["milestoneId"] == milestone["milestoneId"] and l["isSuccess"]}
            assert len(contributions) == 2
            cottage, = [r for r in result["rewards"] if r["rewardId"] == milestone["rewardId"]]
            assert cottage["itemId"] == "cozy-cottage"
            if cottage.get("buildReadyAt"):
                def dt(value):
                    return datetime.fromisoformat(value.replace("Z", "+00:00"))
                remaining = (dt(cottage["buildReadyAt"]) - dt(result["serverTime"])).total_seconds()
                time.sleep(max(0, remaining) + 0.7)
                assert dt(garden()["serverTime"]) >= dt(cottage["buildReadyAt"])
            scene(b, "finished-cottage", 4.3)
            assert b.evaluate("performance.timeOrigin") == document
        deliver("Beside-complete-" + route + "-EN-silent.mp4", scenes)
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("route", choices=["solo", "invited"])
    capture(parser.parse_args().route)
