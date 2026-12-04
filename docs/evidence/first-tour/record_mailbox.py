"""Film the opt-in mailbox lesson on the real local island. No editorial overlays or audio."""
import json
import os
import re
import secrets
import uuid

from playwright.sync_api import expect, sync_playwright
from record_player_routes import deliver, shot
from verify import ORIGIN, request


def run():
    host = request("/auth/register", body={"name": "Alex", "email": uuid.uuid4().hex + "@example.invalid",
                                          "password": secrets.token_urlsafe(18)})
    token = host["token"]
    base = request("/homebases", token)[0]
    garden = lambda: request("/homebases/" + base["id"] + "/garden", token)
    with sync_playwright() as pw:
        opt = {"args": ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
        if os.getenv("QA_CHROME"):
            opt["executable_path"] = os.environ["QA_CHROME"]
        browser = pw.chromium.launch(**opt)
        ctx = browser.new_context(viewport={"width": 440, "height": 740}, device_scale_factor=1.5,
                                  locale="en-US", reduced_motion="no-preference")
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=ORIGIN)
        ctx.add_init_script("if(location.origin===" + json.dumps(ORIGIN)
                            + ")localStorage.setItem('beside.session-token'," + json.dumps(token) + ")")
        page = ctx.new_page()
        page.goto(ORIGIN + "/home")
        target = page.get_by_test_id("tour-world-target")
        invite = page.get_by_test_id("tour-invite")
        qr = page.get_by_label("Island invite QR code", exact=True)
        url = page.get_by_text(re.compile(r"^http://127\.0\.0\.1:\d+/join/"))
        copy = page.get_by_role("button", name="Copy link", exact=True)
        expect(target).to_have_accessible_name("Plant here", timeout=45000)
        doc = page.evaluate("performance.timeOrigin")

        def opt_in():
            expect(page.get_by_role("button", name="Keep exploring")).to_be_visible()
            expect(target).to_have_count(0)
            expect(qr).to_have_count(0)
            invite.click()
            expect(target).to_have_accessible_name("Tap the mailbox")
            expect(qr).to_have_count(0)

        map_clip = shot(page, "mailbox-map", 10.5, [(2.5, target.click), (5.6, opt_in)])
        # Capture no QR/link frames during the slide: dissolve into the same real sheet
        # after opening, with the two shareable values masked at screenshot time.
        target.click()
        expect(qr).to_be_visible()
        expect(copy).to_be_visible()
        page.wait_for_timeout(450)
        sheet = shot(page, "mailbox-invitation", 4.8, [(1.8, copy.click)], privacy_masks=[qr, url])
        expect(page.get_by_text("Link copied", exact=True)).to_be_visible()
        assert page.evaluate("navigator.clipboard.readText()") == ORIGIN + "/join/" + base["inviteCode"]
        assert garden()["firstTour"]["points"] == 0
        page.get_by_role("button", name="Close", exact=True).click()
        expect(target).to_have_count(0)
        assert doc == page.evaluate("performance.timeOrigin")
        deliver("Beside-mailbox-first-invite-EN-silent.mp4", [map_clip, sheet])
        browser.close()


if __name__ == "__main__":
    run()
