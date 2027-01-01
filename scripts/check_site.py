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
    expect(page.locator(".lightbox-img")).to_have_attribute("src", page.evaluate("location.origin") + "/photos/originals/leaves.jpg")
    expect(page.locator("figcaption")).to_be_hidden()
    page.keyboard.press("ArrowRight")
    expect(page.locator(".lightbox-img")).to_have_attribute("src", page.evaluate("location.origin") + "/photos/originals/fox.jpg")
    expect(page.locator("figcaption")).to_be_hidden()
    expect(page.locator("figcaption")).to_be_empty()
    page.keyboard.press("Escape")
    expect(tiles.first).to_be_focused()
    expect(page.locator(".studies, .art, summary")).to_have_count(0)
    expect(page.locator(".hero-tagline")).to_have_text("Naz teaches elementary school children in sunny California. She loves to write and illustrate children’s picture books.")
    photo = page.locator(".owner-photo").bounding_box()
    if width <= 768:
        assert abs(photo["x"] + photo["width"] / 2 - width / 2) < 1
        expected = min(232, max(180, width * .54))
        assert abs(photo["width"] - expected) < 1
        assert photo["y"] < page.locator(".hero-name").bounding_box()["y"]
    elif width >= 786:
        assert photo["width"] == 270


def check_page(page, base, name, width, folder):
    page.mouse.move(0, 0)
    page.goto(f"{base}/{name}.html")
    assert page.evaluate("innerWidth") == width
    local_assets = page.locator('link[rel="stylesheet"]:not([href^="https:"]), script[src]').evaluate_all(
        "nodes => nodes.map(node => node.href || node.src).filter(url => new URL(url).origin === location.origin)")
    assert local_assets and all("?v=" in url for url in local_assets), local_assets
    expect(page.locator("nav a")).to_have_text(
        ["HOME", "ABOUT", "CAKES", "FAVORITE THINGS", "WHAT’S NEW", "CONTACT"])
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
    if name == "about":
        assert page.locator(".about-header-image").evaluate("img=>getComputedStyle(img).transform") == "none"
    if name == "teacher":
        columns = 2 if width <= 768 else 3
        for section, count in (("teacher", 9), ("crafts", 6)):
            images = page.locator(f".{section}-image")
            expect(images).to_have_count(count)
            boxes = [image.bounding_box() for image in images.all()]
            for i, box in enumerate(boxes):
                assert box["height"] >= 100, (section, width, box)
                assert box["y"] < page.locator(f".{section}-subheading").nth(i).bounding_box()["y"]
                if i % columns:
                    assert box["y"] == boxes[i-1]["y"] and box["x"] > boxes[i-1]["x"]
                elif i:
                    assert box["y"] >= boxes[i-1]["y"] + boxes[i-1]["height"]
    if name == "contact":
        social = page.locator(".social-media a")
        expect(social).to_have_count(2)
        expect(social.first).to_have_attribute("href", "https://bsky.app/profile/nazalibhai.bsky.social")
        expect(social.first).to_have_accessible_name("Naz Alibhai on Bluesky")
        expect(social.last).to_have_attribute("href", "https://www.instagram.com/snazzynazzyart/")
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
    parser.add_argument("--base", default="http://127.0.0.1:8164")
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
