# scripts/check_studio.py
"""Exercise only the local studio simulation, including the browser-to-SQLite round trip."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:8164"
api = base + "/api/site"


def publish(page):
    page.locator("#review").click()
    expect(page.locator("dialog")).to_be_visible()
    page.locator("#publish").click()
    expect(page.locator("#progress")).to_contain_text("Published “")


def exercise(page, folder):
    page.goto(base + "/admin/write.html")
    expect(page.locator("#workspace")).to_be_visible()
    page.fill("[name=title]", "Forest Fox, local test")
    expect(page.locator("[name=showTitle]")).not_to_be_checked()
    page.set_input_files("[name=image]", "photos/originals/fox.jpg")
    page.fill("[name=description]", "A fox listening to a singing bird.")
    page.locator("#save").click()
    expect(page.locator("#progress")).to_contain_text("Draft saved")
    expect(page.locator("[name=title]")).to_have_value("Forest Fox, local test")
    page.reload()
    expect(page.locator("#progress")).to_contain_text("saved draft")
    expect(page.locator("[name=title]")).to_have_value("Forest Fox, local test")
    page.screenshot(path=folder / "studio.png", full_page=True)
    assert not page.request.get(api).json()["items"]
    page.locator("#review").click()
    expect(page.locator("#summary")).to_contain_text("without a title")
    page.locator("#back").click()
    expect(page.locator("[name=title]")).to_have_value("Forest Fox, local test")
    print("Draft restored after reload, review cancelled, public collection still empty.", flush=True)
    publish(page)
    page.goto(base)
    expect(page.locator(".portfolio a")).to_have_count(6)
    page.locator(".portfolio a").last.click()
    expect(page.locator("figcaption")).to_be_hidden()
    expect(page.locator(".lightbox-img")).to_have_attribute("alt", "A fox listening to a singing bird.")
    page.locator(".lightbox-img").evaluate("image=>image.decode()")
    page.goto(base + "/admin/")
    upload = page.locator("#order li").nth(5)
    upload.locator("input[type=text]").fill("Fox and bird")
    upload.get_by_role("checkbox").check()
    page.locator("#preview").click()
    page.locator("#confirm").click()
    expect(page.locator("#message")).to_contain_text("updated")
    page.goto(base)
    page.locator(".portfolio a").nth(5).click()
    expect(page.locator("figcaption")).to_have_text("Fox and bird")
    print("New picture hidden by default, renamed and shown from Home.", flush=True)
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(base + "/admin/write.html")
    page.locator(".entry button").first.click()
    expect(page.locator("[name=title]")).to_have_value("Fox and bird")
    expect(page.locator("[name=showTitle]")).to_be_checked()
    page.fill("[name=title]", "")
    expect(page.locator("[name=showTitle]")).not_to_be_checked()
    page.locator("#review").click()
    page.locator("#publish").click()
    expect(page.locator("#progress")).to_contain_text("Published your illustration")
    page.locator(".entry button").first.click()
    expect(page.locator("[name=title]")).to_have_value("")
    page.fill("[name=title]", "Updated picture")
    page.check("[value=cakes]")
    publish(page)
    page.goto(base + "/cakes.html")
    expect(page.locator(".cakes a")).to_have_count(20)
    expect(page.locator(".cakes a").first).to_have_attribute("data-caption", "Updated picture")
    page.goto(base + "/admin/write.html")
    page.check("[value=posts]")
    page.fill("[name=title]", "A note from the classroom")
    page.fill("[name=body]", "One paragraph.\n\nA second paragraph with <b>literal text</b>.")
    page.fill("[name=link]", "https://www.scbwi.org/")
    page.fill("[name=linkText]", "SCBWI")
    page.screenshot(path=folder / "news-mobile.png", full_page=True)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    publish(page)
    page.goto(base + "/announcements.html")
    expect(page.locator(".post")).to_have_count(3)
    expect(page.locator(".post-paragraph").nth(1)).to_contain_text("<b>literal text</b>")
    print("Editing, moving a picture to Cakes, phone publishing, link and literal post text verified.", flush=True)

    headers = {"Origin": base}
    revision = page.request.get(api).json()["revision"]
    data = dict(revision=revision, section="posts", title="Test", body="Body")
    for label, changes, extra, expected in [
        ("wrong role", {}, {"x-test-role": "visitor"}, 403),
        ("foreign origin", {}, {"Origin": "https://example.org"}, 403),
        ("missing description", {"section": "cakes"}, {}, 400),
        ("stale editor", {"revision": "old"}, {}, 409),
        ("invalid link", {"link": "http://example.org"}, {}, 400),
        ("fake picture", {"image": dict(name="x.png", mimeType="image/png", buffer=b"invalid"), "description": "sample"}, {}, 400),
    ]:
        result = page.request.post(base + "/admin/publish", multipart={**data, **changes}, headers={**headers, **extra})
        assert result.status == expected, (label, result.status, result.text())
        print(label, result.status, flush=True)
    assert len(page.request.get(api).json()["items"]) == 2
    page.goto(base + "/admin/write.html")
    page.check("[value=posts]")
    page.fill("[name=title]", "Keep this draft")
    page.fill("[name=body]", "A future post")
    page.locator("#save").click()
    expect(page.locator("#progress")).to_contain_text("Draft saved")
    page.locator(".entry").filter(has_text="Updated picture").get_by_role("button").click()
    page.fill("[name=title]", "Another edit")
    publish(page)
    page.reload()
    expect(page.locator("[name=title]")).to_have_value("Keep this draft")
    print("Publishing an unrelated edit preserves the draft.", flush=True)
    page.locator(".entry").filter(has_text="Another edit").get_by_role("button").click()
    page.fill("[name=title]", "Draft edit")
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#save").click()
    expect(page.locator("#progress")).to_contain_text("Draft saved")
    update = dict(data, revision=page.request.get(api).json()["revision"])
    assert page.request.post(base + "/admin/publish", multipart=update, headers=headers).ok
    page.reload()
    expect(page.locator("#progress")).to_contain_text("This draft edits")
    publish(page)
    items = page.request.get(api).json()["items"]
    assert len(items) == 3 and items[-1]["title"] == "Draft edit"
    print("An older draft still edits the same entry after another publication.", flush=True)
    picture_key = items[-1]["photo"]["key"]
    page.locator(".entry").filter(has_text="Draft edit").get_by_role("button").click()
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#withdraw").click()
    expect(page.locator("#progress")).to_contain_text("Taken off")
    assert len(page.request.get(api).json()["items"]) == 2
    assert page.request.get(api + "?picture=" + picture_key).status == 404
    print("Withdrawn picture is no longer publicly reachable.", flush=True)

    original = page.request.get(api).json()["originalPosts"]
    assert len(original) == 2
    for post in original:
        page.locator(".entry").filter(has_text=post["title"]).get_by_role("button").click()
        expect(page.locator("[name=body]")).to_have_value(post["body"])
        expect(page.locator("#picture")).to_have_attribute("src", post["photo"]["src"])
        expect(page.locator("#withdraw")).to_be_hidden()
        expect(page.locator("[value=cakes]")).to_be_disabled()
        page.fill("[name=body]", post["body"] + " Local correction.")
        publish(page)

    # Two announcements added on the same date must stay in publication order.
    for title in ["New agent (test)", "New book (test)"]:
        page.check("[value=posts]")
        page.fill("[name=title]", title)
        page.fill("[name=body]", "Local example only.")
        publish(page)
    page.goto(base + "/announcements.html")
    posts = page.locator(".post")
    expect(posts).to_have_count(6)
    expect(page.locator(".post-title")).to_have_text([
        "New book (test)", "New agent (test)", "Test", "A note from the classroom",
        original[0]["title"], original[1]["title"]])
    for index, post in enumerate(original, start=4):
        row = posts.nth(index)
        expect(row).to_contain_text("Local correction.")
        expect(row.locator("time")).to_have_attribute("datetime", post["date"])
        expect(row.locator("img")).to_have_attribute("src", post["photo"]["src"])
        if post.get("link"):
            expect(row.locator("a")).to_have_attribute("href", post["link"])
    print("Two same-day announcements appear first, followed by older news. Both originals edited in place.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page()
        page.on("pageerror", lambda e: print("ERROR", e))
        page.on("response", lambda r: print(r.status, r.url) if r.status >= 400 else None)
        exercise(page, args.output)
        browser.close()


if __name__ == "__main__":
    main()
