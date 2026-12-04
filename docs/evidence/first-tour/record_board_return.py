"""Film a return to the board: two real taps, one check-in, no new reward."""
import json
import os

from playwright.sync_api import expect, sync_playwright

from record_intro_walk import register
from record_player_routes import deliver, shot
from verify import ORIGIN, request


def run():
    token = register("Alex")
    base = request("/homebases", token)[0]
    garden_path = "/homebases/" + base["id"] + "/garden"
    title = "Walk to the park after lunch"
    compact = os.environ.get("QA_COMPACT") == "1"

    def garden():
        return request(garden_path, token)

    with sync_playwright() as pw:
        opt = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
        if os.getenv("QA_CHROME"):
            opt["executable_path"] = os.environ["QA_CHROME"]
        browser = pw.chromium.launch(**opt)
        ctx = browser.new_context(viewport={"width": 375 if compact else 440, "height": 667 if compact else 740},
                                  device_scale_factor=1.5, locale="en-US",
                                  reduced_motion="reduce" if compact else "no-preference")
        ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN)
                            + ")localStorage.setItem('beside.session-token'," + json.dumps(token) + ")")
        page = ctx.new_page()
        page.set_default_timeout(15000)
        by = page.get_by_test_id
        page.goto(ORIGIN + "/home")
        # Complete the prerequisite lessons using the same real controls as a first-time player.
        target = by("tour-world-target")
        expect(target).to_have_accessible_name("Plant here", timeout=45000)
        target.click()
        by("tour-learn-walk").click()
        target.click()
        page.get_by_role("button", name="Move here", exact=True).click()
        by("tour-learn-board").click()
        target.click()
        by("intro-milestone-name").fill(title)
        by("intro-milestone-save").click()
        note, done_note = by("intro-milestone-pending"), by("intro-milestone-completed")
        open_guide, finish_guide = by("intro-return-board-guide"), by("intro-return-activity-guide")
        finish = by("intro-complete-action")
        expect(note).to_contain_text(title)
        expect(open_guide).to_have_count(0)
        before = garden()
        pin = before["introMilestone"]
        assert not pin["completed"] and before["introReward"] == {"earned": True, "points": 10}
        assert before["firstTour"]["points"] == 0 and not before["firstTour"]["started"]
        before_state = request("/state", token)
        posts = []
        def capture(req):
            if req.url.endswith("/logs") and req.method == "POST":
                posts.append(req.post_data_json["milestoneId"])
        page.on("request", capture)
        by("bulletin-close").click()
        def reopen():
            page.get_by_role("button", name="Bulletin board", exact=True).press("Enter")
        def open_pin():
            expect(open_guide).to_be_visible()
            expect(note).to_contain_text(title)
            expect(note).to_be_in_viewport(ratio=0.9)
            note.click()
        def complete():
            expect(finish_guide).to_be_visible()
            expect(finish).to_have_text("Mark complete")
            expect(finish).to_be_in_viewport(ratio=0.9)
            assert not posts and not garden()["introMilestone"]["completed"]
            finish.click()
        def scene(name, duration, actions=()):
            if compact:
                for _, action in actions:
                    action()
                return None
            return shot(page, name, duration, actions)
        board = scene("return-to-pending-note", 7.2, [(1.7, reopen), (5.7, open_pin)])
        expect(finish_guide).to_be_visible()
        detail = scene("complete-my-board-goal", 7.6, [(3.7, complete)])
        expect(by("milestone-done")).to_contain_text("Milestone completed")
        expect(finish_guide).to_have_count(0)
        by("activity-world-back").click()
        expect(by("first-island-tour")).to_be_visible(timeout=20000)
        reopen()
        expect(done_note).to_contain_text(title)
        expect(done_note).to_contain_text("Completed")
        expect(open_guide).to_have_count(0)
        pin_result = scene("completed-note-return", 3.8)
        assert posts == [pin["id"]]
        after = garden()
        assert after["introMilestone"] == {**pin, "completed": True}
        assert before["introReward"] == after["introReward"] and before["firstTour"] == after["firstTour"]
        state = request("/state", token)
        successes = [l for l in state["logs"] if l["milestoneId"] == pin["id"] and l["isSuccess"]]
        assert len(successes) == 1 and state["rewards"] == before_state["rewards"]
        # A new document reads completion from the server; the glove does not come back.
        page.goto(ORIGIN + "/home")
        expect(by("first-island-tour")).to_be_visible(timeout=30000)
        reopen()
        expect(done_note).to_contain_text(title)
        expect(open_guide).to_have_count(0)
        if not compact:
            deliver("Beside-board-return-complete-EN-silent.mp4", [board, detail, pin_result])
        print("PASS: only the explicit tap wrote a log; 1 success, 10 personal points, 0 team points; reload persisted.")
        browser.close()


if __name__ == "__main__":
    run()
