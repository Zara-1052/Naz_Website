# scripts/check_layout.py
"""Exercise layout boundaries and save full-page screenshots. Never sign in or publish."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

LOCAL = "http://127.0.0.1:8164"
PUBLIC = "https://www.nazalibhai.com"
PAGES = ["index.html", "about.html", "cakes.html", "teacher.html", "announcements.html",
         "contact.html", "dubai.html", "practice/"]
WIDTHS = [320, 375, 390, 430, 540, 541, 680, 681, 740, 741, 768, 769, 820,
          1024, 1150, 1151, 1280, 1440, 1920]


def inspect(page, name, width):
    height = 390 if width == 820 else 844
    page.set_viewport_size(dict(width=width, height=height))
    page.evaluate("document.fonts.ready")
    assert page.evaluate("innerWidth") == width
    problems = page.evaluate("""() => {
      const issues = [];
      if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal scroll');
      const boxes = selector => [...document.querySelectorAll(selector)]
        .map(e => e.getBoundingClientRect()).filter(b => b.width && b.height);
      for (const selector of ['header > *', 'nav a', '.teacher-row', '.crafts-row', '.gallery-tile',
                              '.post', '.columns > div', '.hero > *', '#order li', '.entry']) {
        const rects = boxes(selector);
        for (const [i,a] of rects.entries()) {
          if (a.left < -1 || a.right > innerWidth + 1) issues.push(selector+' outside viewport');
          for (const b of rects.slice(i+1)) {
            if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
                Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) issues.push(selector+' overlap');
          }
        }
      }
      for (const selector of ['.teacher-image', '.crafts-image']) {
        const rects = boxes(selector);
        if (rects.length && (rects.some(r=>r.height < 100) ||
          rects.filter(r=>r.top === rects[0].top).length !== (innerWidth<=768 ? 2 : 3)))
          issues.push(selector+' collapsed or wrong grid');
      }
      for (const selector of ['.portfolio', '.cakes']) {
        const rects = boxes(selector+' a img');
        if (!rects.length) continue;
        const columns = innerWidth > 680 ? 3 : selector === '.cakes' ? 2 : 1;
        if (rects.filter(r=>r.top===rects[0].top).length !== columns) issues.push(selector+' wrong grid');
        if (rects.some(r=>r.height<40)) issues.push(selector+' collapsed image');
      }
      return issues;
    }""")
    if name == "index":
        photo = page.locator(".owner-photo").bounding_box()
        if width <= 768 and abs(photo["x"] + photo["width"]/2 - width/2) > 1:
            problems.append("portrait off center")
        # Desktop reserves 420px for the bio, 64px padding and a 32px gap.
        expected = min(270, width - 516) if width > 768 else min(232, max(180, width * .54))
        if abs(photo["width"] - expected) > 1:
            problems.append(("portrait width", photo["width"]))
    if name == "contact" and width <= 768:
        form = page.locator(".contact-form").bounding_box()
        if abs(form["x"] + form["width"]/2 - width/2) > 1:
            problems.append("form off center")
    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    args.output.mkdir(parents=True)
    base = PUBLIC if args.live else LOCAL
    pages = PAGES if args.live else PAGES + ["admin/", "admin/write.html", "admin/about.html"]
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(reduced_motion="reduce")
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: errors.append((r.url,r.status)) if r.status>=400 and r.url.startswith(base) else None)
        page.route("https://formspree.io/**", lambda route: route.abort())
        for route in pages:
            name = route.replace(".html", "").strip("/").replace("/", "-")
            page.goto(base + "/" + route)
            if route == "announcements.html":
                expect(page.locator(".post").first).to_be_visible()
            if route.endswith("/"):
                expect(page.locator("#order li").first).to_be_visible()
            if route == "admin/write.html":
                page.check("[value=posts]")
                expect(page.locator(".entry").first).to_be_visible()
            if route == "admin/about.html":
                expect(page.locator("#bio")).to_be_visible()
            if route == "about.html":
                expect(page.locator(".about-paragraph").first).to_be_visible()
                expect(page.locator(".about-text a[href='/dubai.html']")).to_have_count(1)
            page.evaluate("""Promise.all([...document.images].filter(i=>i.offsetWidth).map(i=>{
              i.loading='eager';return i.decode()
            }))""")
            if page.locator(".posts-status").count():
                errors.append((route, "feed failed"))
            for width in WIDTHS:
                problems = inspect(page, name, width)
                if problems:
                    errors.append((name, width, problems))
                if problems or width in [320, 390, 769, 1024, 1440, 1920]:
                    # Capture in one frame. Chrome's tiled full-page screenshot can
                    # repeat the first screen after a rapid viewport change.
                    height = page.evaluate("document.documentElement.scrollHeight")
                    page.set_viewport_size(dict(width=width, height=height))
                    page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))")
                    page.screenshot(path=args.output / f"{name}-{width}.png", animations="disabled")
            print(route, len(WIDTHS), "sizes checked", flush=True)
        browser.close()
    print("Widths", WIDTHS)
    assert not errors, errors
    print("Passed", len(pages)*len(WIDTHS), "layouts")


if __name__ == "__main__":
    main()
