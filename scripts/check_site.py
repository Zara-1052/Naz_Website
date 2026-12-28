# scripts/check_site.py
"""Check the built site with Playwright and local Chrome. Never submit the contact form."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def check_home(page, width):
    tiles = page.locator(".portfolio a")
    expect(tiles).to_have_count(5)
    names = ["fox", "turtle", "elephants", "squirrel", "leaves"]
    boxes = []
    for i, name in enumerate(names):
        tile = tiles.nth(i)
        expect(tile).to_have_attribute("href", f"/photos/originals/{name}.jpg")
        boxes.append(tile.bounding_box())
    if width <= 680:
        assert all(a["y"] < b["y"] for a, b in zip(boxes, boxes[1:]))
        page.locator(".hamburger-menu").click()
        expect(page.locator("nav a").last).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator("nav a").last).to_be_hidden()
    else:
        assert len({b["y"] for b in boxes}) == 2
        assert boxes[0]["y"] == boxes[2]["y"] < boxes[3]["y"] == boxes[4]["y"]
    tiles.first.click()
    page.keyboard.press("ArrowLeft")
    expect(page.locator("figcaption")).to_have_text("Jumping in Leaves")
    page.keyboard.press("ArrowRight")
    expect(page.locator("figcaption")).to_have_text("Forest Fox")
    page.keyboard.press("Escape")
    expect(tiles.first).to_be_focused()
    page.locator("summary").click()
    expect(page.locator(".art a")).to_have_count(18)
    expect(page.locator(".studies p")).to_be_visible()
    expect(page.locator(".studies p")).to_contain_text("Genevieve")


def check_page(page, base, name, width, folder):
    page.mouse.move(0, 0)
    page.goto(f"{base}/{name}.html")
    assert page.evaluate("innerWidth") == width
    expect(page.locator("nav a")).to_have_text(
        ["Home", "About", "Cakes", "Favorite Things", "What’s New", "Contact"])
    if name == "announcements":
        expect(page.locator(".post")).to_have_count(2)
        expect(page.locator(".post-title").first).to_have_text("Zain’s Spicy Situation")
        expect(page.locator(".post-link")).to_have_attribute(
            "href", "https://www.teachercreatedmaterials.com/asian-voices-in-childrens-literature-writing-contest-winners")
    if name == "cakes":
        expect(page.locator(".cakes a")).to_have_count(19)
    page.evaluate("document.fonts.ready")
    page.evaluate("""Promise.all([...document.images].filter(i=>i.offsetWidth).map(i=>{
      i.loading='eager';return i.decode()
    }))""")
    assert page.evaluate("document.documentElement.scrollWidth") == width, (name, width)
    if width in (390, 1280):
        page.screenshot(path=folder / f"{name}-{width}.png", full_page=True, animations="disabled")
    if name == "index":
        page.locator(".portfolio a").first.hover()
        check_home(page, width)
    if name == "contact":
        # Invalid input must stay on this page and keep the draft.
        page.fill('[name=first_name]', "Local")
        page.fill('[name=last_name]', "Check")
        page.fill('[name=email]', "test@example.com")
        page.fill("textarea", "Short")
        page.locator("button[type=submit]").click()
        expect(page.locator("#formStatus")).to_contain_text("10 characters")
        expect(page.locator("textarea")).to_have_value("Short")
    print(width, name, "ok", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--base", default="http://127.0.0.1:8163")
    args = parser.parse_args()
    args.output.mkdir(parents=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)
        page.route("https://formspree.io/**", lambda route: route.abort())
        for width in (390, 1280, 320, 800, 1024):
            page.set_viewport_size({"width": width, "height": 844})
            for name in ("index", "about", "announcements", "cakes", "teacher", "contact", "dubai"):
                check_page(page, args.base.rstrip("/"), name, width, args.output)
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    main()
