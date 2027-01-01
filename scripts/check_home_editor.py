# scripts/check_home_editor.py
"""Check practice and changing the homepage on the local simulator only."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:8164"
api = base + "/api/site"

def exercise(page, folder):
    feed = page.request.get(api).json()
    assert len(feed['order']) == 5
    assert "Forest Fox" not in page.request.get(base).text()
    title = "Which way? <East> & West"
    description = "A sea turtle holds a map."
    first = page.locator("#order li").first
    for path in ("practice", "admin"):
        page.goto(f"{base}/{path}/")
        expect(page.locator("#intro")).to_have_value(feed["intro"])
        assert page.evaluate("innerWidth === document.documentElement.scrollWidth")
        page.screenshot(path=folder / f"{path}.png", full_page=True)
        expect(first.get_by_role("checkbox")).not_to_be_checked()
        expect(first.locator("input[type=text]")).to_have_value("Forest Fox")
        first.locator("input[type=text]").fill("")
        page.fill("#intro", "I love drawing foxes and turtles.")
        page.get_by_role("button", name="Move Lost Turtle earlier").click()
        expect(first.locator("input[type=text]")).to_have_value("Lost Turtle")
        first.locator("input[type=text]").fill(title)
        first.get_by_role("checkbox").check()
        first.locator("summary").click()
        first.locator("textarea").fill(description)
        page.locator("#preview").click()
        expect(page.locator("#pictures img").first).to_have_attribute("alt", description)
        page.locator("#pictures img").first.evaluate("i=>i.decode()")
        page.screenshot(path=folder / f"{path}-preview.png", full_page=True)
        page.locator("#pictures a").first.click()
        expect(page.locator("figcaption")).to_have_text(title)
        page.keyboard.press("ArrowRight")
        expect(page.locator("figcaption")).to_be_hidden()
        page.keyboard.press("Escape")
        assert page.request.get(api).json() == feed
        page.locator("#confirm").click()
        if path == "practice":
            expect(page.locator("#message")).to_contain_text("Nothing on your site changed")
            assert page.request.get(api).json() == feed
            print("Practice did not publish.")
        else:
            expect(page.locator("#message")).to_contain_text("updated")
            page.goto(base)
            expect(page.locator(".hero-tagline")).to_have_text("I love drawing foxes and turtles.")
            expect(page.locator(".portfolio a").first).to_have_attribute("href", "/photos/originals/turtle.jpg")
            page.locator(".portfolio a").first.click()
            expect(page.locator("figcaption")).to_have_text(title)
            expect(page.locator(".lightbox-img")).to_have_attribute("alt", description)
            page.keyboard.press("ArrowRight")
            expect(page.locator("figcaption")).to_be_hidden()
            expect(page.locator("figcaption")).to_be_empty()
            print("Introduction, order, title and description reached the page and viewer.")

    page.goto(base + "/admin/")
    expect(page.locator("#order li").nth(1).locator("input[type=text]")).to_have_value("")
    page.locator("#hide-titles").click()
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#reset").click()
    expect(first.get_by_role("checkbox")).to_be_checked()
    page.locator("#hide-titles").click()
    page.locator("#preview").click()
    page.locator("#confirm").click()
    expect(page.locator("#message")).to_contain_text("updated")
    page.reload()
    expect(first.get_by_role("checkbox")).not_to_be_checked()
    expect(first.locator("input[type=text]")).to_have_value(title)
    page.goto(base)
    expect(page.locator(".portfolio a").first).to_have_attribute("href", "/photos/originals/turtle.jpg")
    page.locator(".portfolio a").first.click()
    expect(page.locator("figcaption")).to_be_hidden()
    expect(page.locator(".lightbox-img")).to_have_attribute("alt", description)
    print("Undo and hide-all preserve the wording and image description.")
    data = dict(action="home", revision=feed["revision"], introduction="stale")
    url = base + "/admin/publish"
    assert page.request.post(url, multipart=data, headers={"Origin":base}).status == 409
    data["revision"] = page.request.get(api).json()["revision"]
    assert page.request.post(url, multipart=data, headers={"Origin":base}).status == 400
    print("Rejected stale revision and incomplete picture list.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    args.folder.mkdir(parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        exercise(browser.new_page(viewport={"width":390, "height":844}), args.folder)
        browser.close()
