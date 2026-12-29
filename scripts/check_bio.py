# scripts/check_bio.py
"""Exercise biography publishing only against an isolated local database."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:8164"
API = BASE + "/api/site"
PUBLISH = BASE + "/admin/publish"


def check(page, folder):
    original = page.request.get(API).json()
    text = original["bio"]
    assert text == json.loads(Path("content/about.json").read_text())["bio"]
    page.goto(BASE + "/admin/")
    page.get_by_role("link", name="Edit my About page").click()
    field = page.locator("#bio")
    expect(field).to_have_value(text)
    page.screenshot(path=folder / "editor.png", full_page=True)
    page.locator("#preview").click()
    expect(page.locator("#confirm")).to_be_disabled()
    expect(page.locator("#copy a")).to_have_text("cooking camp for kids")
    page.screenshot(path=folder / "preview.png", full_page=True)
    page.locator("#back").click()

    field.fill("   ")
    page.locator("#preview").click()
    expect(field).to_be_visible()
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#reset").click()
    expect(field).to_have_value(text)

    for invalid in ("   ", "x" * 12001):
        # Use browser FormData so the empty first revision is sent, too.
        status = page.evaluate("""async ([revision, bio]) => {
            const form = new FormData();
            form.set('action', 'about');
            form.set('revision', revision);
            form.set('bio', bio);
            return (await fetch('/admin/publish', {method:'POST', body:form})).status;
        }""", [original["revision"], invalid])
        assert status == 400, status
    print("Original text, preview link, undo and empty/oversize validation passed.")

    edited = "I teach & draw. <b>Literal text</b> $&\n\nA second paragraph."
    field.fill(edited)
    page.locator("#preview").click()
    expect(page.locator("#copy b")).to_have_count(0)
    expect(page.locator("#copy a")).to_have_attribute("href", "/dubai.html")
    assert page.request.get(API).json() == original
    page.locator("#confirm").click()
    expect(page.locator("#message")).to_contain_text("published")
    saved = page.request.get(API).json()
    assert saved["bio"] == edited
    assert saved == {**original, "bio": edited, "revision": saved["revision"]}
    page.reload()
    expect(field).to_have_value(edited)

    reader = page.context.browser.new_page(java_script_enabled=False)
    for url in ("/about", "/about.html"):
        reader.goto(BASE + url)
        expect(reader.locator(".about-paragraph").first).to_have_text(edited.splitlines()[0])
        expect(reader.locator(".about-paragraph").nth(1)).to_have_text("A second paragraph.")
        expect(reader.locator(".about-text b")).to_have_count(0)
        expect(reader.locator(".about-text a")).to_have_attribute("href", "/dubai.html")
        expect(reader.locator(".footer-logos a")).to_have_count(3)
        expect(reader.locator(".about-header-image")).to_be_visible()
    reader.close()
    print("Published and reopened. Both public URLs served escaped text and the article link without JS.")

    # Simulate a second device saving while the first editor still has an older copy.
    other = { "action": "about", "revision": saved["revision"], "bio": text }
    assert page.request.post(PUBLISH, multipart=other, headers={"Origin": BASE}).ok
    field.fill("My unsaved version")
    page.locator("#preview").click()
    page.locator("#confirm").click()
    expect(page.locator("#message")).to_contain_text("changed elsewhere")
    expect(field).to_have_value("My unsaved version")
    assert page.request.get(API).json()["bio"] == text
    page.locator("#preview").click()
    page.locator("#confirm").click()
    expect(page.locator("#message")).to_contain_text("published")
    print("Stale edit preserved locally. A new review is required before republishing.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    output = parser.parse_args().output
    output.mkdir(parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 390, "height": 844})
        check(page, output)
        browser.close()
