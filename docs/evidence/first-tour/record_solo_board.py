"""Record the solo board lesson from real English gameplay against the local API/DB."""
import json
import os

from playwright.sync_api import expect, sync_playwright

from record_intro_walk import register
from record_player_routes import deliver, shot
from verify import ORIGIN, request


def run():
    token = register("Alex")
    base = request("/homebases", token)[0]
    api_path = "/homebases/" + base["id"] + "/garden"
    garden = lambda: request(api_path, token)
    title = "Walk to the park after lunch"
    with sync_playwright() as pw:
        opts = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
        if os.getenv("QA_CHROME"):
            opts["executable_path"] = os.environ["QA_CHROME"]
        browser = pw.chromium.launch(**opts)
        ctx = browser.new_context(viewport={"width": 440, "height": 740}, device_scale_factor=1.5,
                                  locale="en-US", reduced_motion="no-preference")
        ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN) +
                            ")localStorage.setItem('beside.session-token'," + json.dumps(token) + ")")
        page = ctx.new_page()
        page.set_default_timeout(12000)
        page.goto(ORIGIN + "/home")
        target = page.get_by_test_id("tour-world-target")
        offer = page.get_by_test_id("tour-learn-board")
        name = page.get_by_test_id("intro-milestone-name")
        save = page.get_by_test_id("intro-milestone-save")
        pending = page.get_by_test_id("intro-milestone-pending")
        expect(target).to_have_accessible_name("Plant here", timeout=45000)
        target.click()
        expect(offer).to_have_count(0)
        page.get_by_test_id("tour-learn-walk").click()
        expect(target).to_have_accessible_name("Tap the grass")
        walk = shot(page, "solo-board-first-walk", 7.8, [(1.4, target.click),
                    (3.1, page.get_by_role("button", name="Move here", exact=True).click)])
        expect(offer).to_be_visible()
        before = garden()
        assert before["introMilestone"] is None and before["introReward"] == {"points": 10, "earned": True}
        assert not before["firstTour"]["started"] and before["firstTour"]["points"] == 0
        def tap_board():
            expect(target).to_have_accessible_name("Open the board")
            target.click()
        spotlight = shot(page, "solo-board-glove", 7.0, [(1.7, offer.click), (5.7, tap_board)])
        expect(name).to_have_value("Take a walk tomorrow")
        def replace_name():
            name.fill(title)
        editor = shot(page, "solo-board-write", 8.4, [(2.1, replace_name), (4.8, save.click)])
        expect(pending).to_contain_text("Pending")
        expect(pending).to_contain_text(title)
        after = garden()
        pin = after["introMilestone"]
        assert pin["name"] == title and pin["completed"] is False
        assert before["introReward"] == after["introReward"] and before["firstTour"] == after["firstTour"]
        state = request("/state", token)
        assert any(m["id"] == pin["id"] and not m["rewardId"] for m in state["milestones"])
        assert not any(l["milestoneId"] == pin["id"] for l in state["logs"])
        page.reload()
        expect(page.get_by_test_id("first-island-tour")).to_be_visible(timeout=45000)
        expect(offer).to_have_count(0)
        assert garden()["introMilestone"] == pin
        page.get_by_role("button", name="Bulletin board", exact=True).press("Enter")
        expect(pending).to_contain_text(title)
        pending.click()
        expect(page.get_by_test_id("activity-detail-name")).to_contain_text(title, timeout=15000)
        deliver("Beside-solo-board-milestone-EN-silent.mp4", [walk, spotlight, editor])
        print("PASS: real pending achievement persisted; personal welcome bonus and team milestone unchanged.")
        browser.close()


if __name__ == "__main__":
    run()
