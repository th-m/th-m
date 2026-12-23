import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const position = (page: Page) => page.getByRole("slider", { name: "Playback position" });
const mobile = () => test.info().project.name === "mobile";

async function drawer(page: Page, open: boolean) {
  if (!mobile()) return;
  const trigger = page.locator(".sb-drawer-trigger");
  await expect(trigger).toBeVisible();
  if (await trigger.getAttribute("aria-expanded") !== String(open)) await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", String(open));
}

// The Rhythm playback mode and the Rhythm chart are distinct controls.
function tool(page: Page, name: string) {
  return button(page, name).and(page.locator('[aria-controls^="sb-tool-"]'));
}

async function switchMode(page: Page, name: "Melody" | "Rhythm") {
  const wasOpen = mobile() && await page.locator(".sb-drawer-trigger").getAttribute("aria-expanded") === "true";
  await drawer(page, true);
  const mode = page.locator(".sb-palette").getByRole("button", { name, exact: true });
  await mode.click();
  await expect(mode).toHaveAttribute("aria-pressed", "true");
  if (!wasOpen) await drawer(page, false);
}

async function checkPracticeKeys(page: Page) {
  const settings = page.locator("#sb-tools .sb-palette");
  const keys = settings.getByRole("button");
  await expect(keys).toHaveText(["", "", "", "", "", ""]);
  await expect(keys.locator("svg")).toHaveCount(6);
  for (const name of ["Melody", "Rhythm", "Loop", "Guided practice", "Sing & Strum", "Play from memory"]) {
    await expect(settings.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", /^(true|false)$/);
  }
  return keys;
}

async function startLoop(page: Page) {
  await drawer(page, true);
  await button(page, "Loop").click();
}

async function swipeDrawer(page: Page, delta: number, area = ".sb-tool-head") {
  const header = page.locator(area);
  await expect(header).toBeInViewport();
  await (await header.elementHandle())!.waitForElementState("stable");
  const box = (await header.boundingBox())!;
  const x = box.x + 48;
  const y = box.y + box.height / 2;
  const client = await page.context().newCDPSession(page);
  try {
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (const fraction of [0.25, 0.5, 1]) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x, y: y + delta * fraction }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await client.detach();
  }
}

async function checkPrint(page: Page, name: "Chords" | "Rhythm") {
  await page.evaluate(() => { window.print = () => {}; });
  await button(page, "Print " + name).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  const paper = page.locator(".sb-paper:visible");
  await expect(paper).toHaveCount(1);
  await expect(paper).toHaveAttribute("data-tab", name);
  await expect(paper).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(paper.locator(".sb-heading")).toBeVisible();
  await expect(paper.locator(".sb-heading dl")).toBeVisible();
  await expect(page.locator(".sb-page :is(button,iframe,footer,.sb-practice,.sb-dock):visible")).toHaveCount(0);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const content = pdf.toString("latin1");
  expect(content.match(/\/Type\s*\/Page\b/g), name).toHaveLength(1);
  // A panel that unmounts when Chromium switches to paper width still
  // yields one page, but that blank page has no embedded text fonts.
  expect(content, name + " must include printed text").toMatch(/\/FontDescriptor\b/);
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
}

test("songbook entries read down balanced columns without clipping or overlap", async ({ page }, info) => {
  const desktop = info.project.name === "desktop";
  await page.goto("/songs");
  const links = page.locator(".sb-catalog li a");
  const count = parseInt(await page.locator(".sb-contents span").innerText(), 10);
  await expect(links).toHaveCount(count);

  for (const width of desktop ? [1998, 921] : [390, 320]) {
    await page.setViewportSize({ width, height: desktop ? 1303 : 844 });
    await page.evaluate(() => document.fonts.ready);
    const entries = await links.evaluateAll(items => items.map(link => {
      const { left, right, top, bottom } = link.getBoundingClientRect();
      const list = link.closest("ol")!.getBoundingClientRect();
      const labels = Array.from(link.querySelectorAll(".sb-track, .sb-title, .sb-signature"));
      const fits = labels.length === 3 && labels.every((label, i) => {
        const box = label.getBoundingClientRect();
        const previous = i ? labels[i - 1].getBoundingClientRect().right : left;
        return box.width > 0 && box.height > 0 && box.left >= previous && box.right <= right &&
          box.top >= top && box.bottom <= bottom && label.scrollWidth <= label.clientWidth + 1 &&
          label.scrollHeight <= label.clientHeight + 1;
      });
      const contained = left >= Math.max(0, list.left) && right <= Math.min(innerWidth, list.right) + 1 &&
        link.scrollWidth <= link.clientWidth + 1;
      return { left, right, top, bottom, fits, contained, number: Number(labels[0]?.textContent), title: labels[1]?.textContent };
    }));

    const rows = desktop ? Math.ceil(count / 2) : count;
    for (const [index, entry] of entries.entries()) {
      const context = width + "px " + entry.title;
      expect(entry.number, context).toBe(index + 1);
      expect(entry.contained, context).toBe(true);
      expect(entry.fits, context).toBe(true);
      const first = index < rows ? 0 : rows;
      expect(entry.left, context).toBe(entries[first].left);
      if (index > first) expect(entry.top, context).toBeGreaterThanOrEqual(entries[index - 1].bottom);
      if (index >= rows) expect(entry.left, context).toBeGreaterThanOrEqual(entries[0].right);
    }
  }
});

test("the full catalog keeps its labels and sends the Christmas selection to SoundSculpt", async ({ page }) => {
  const destination = "https://songbook.soundsculpt.app/?filter=christmas";
  await page.route("https://songbook.soundsculpt.app/**", route => route.fulfill({ body: "Songbook" }));
  const all = page.getByRole("link", { name: "All songs", exact: true });
  const christmas = page.getByRole("link", { name: "Christmas", exact: true });
  const entries = page.locator(".sb-catalog li");
  const tracks = entries.locator("a .sb-track");
  const count = page.locator(".sb-contents span");
  const numbers = Array.from({ length: 21 }, (_, i) => String(i + 1).padStart(2, "0"));
  const excluded = ["as-the-world-caves-in", "be-thou-my-vision", "going-home", "hallelujah", "the-sound-of-silence"];

  await page.goto("/songs/");
  await expect(all).toHaveAttribute("aria-current", "page");
  await expect(christmas).toHaveAttribute("href", destination);
  await expect(tracks).toHaveText(numbers);
  const slugs = await entries.locator("a").evaluateAll(links =>
    links.map(link => new URL((link as HTMLAnchorElement).href).pathname.split("/")[2]));
  const included = numbers.filter((_, i) => !excluded.includes(slugs[i]));
  await expect(entries.locator(".sb-tag:visible")).toHaveText(included.map(() => "Christmas"));
  await expect(entries.filter({ has: page.locator(".sb-tag") }).locator(".sb-track")).toHaveText(included);

  await expect(count).toHaveText("21 songs");
  await christmas.click();
  await expect(page).toHaveURL(destination);
  await page.goBack();
  await expect(page).toHaveURL(/\/songs\/?$/);
  await expect(tracks).toHaveText(numbers);
});

test("Christmas catalog links redirect while other filters and individual songs stay local", async ({ page }) => {
  const destination = "https://songbook.soundsculpt.app/?filter=christmas";
  await page.route("https://songbook.soundsculpt.app/**", route => route.fulfill({ body: "Songbook" }));
  for (const path of ["/songs?filter=christmas", "/songs/?filter=christmas", "/songs/?source=qr&filter=Christmas"]) {
    await page.goto(path);
    await expect(page).toHaveURL(destination);
  }
  await page.goto("/songs/?filter=other");
  await expect(page.locator(".sb-catalog li")).toHaveCount(21);
  await page.goto("/songs/angels-we-have-heard-on-high/?filter=christmas");
  const pager = page.getByRole("navigation", { name: "Songbook" });
  await expect(pager).toContainText("01 / 16");
  await pager.getByRole("link", { name: "Next song, Away in a Manger" }).click();
  await expect(page).toHaveURL(/\/songs\/away-in-a-manger\/?\?filter=christmas$/);
  await page.reload();
  await expect(pager).toContainText("02 / 16");
  await pager.getByRole("link", { name: "Christmas songs" }).click();
  await expect(page).toHaveURL(destination);
});

test("mobile practice drawer expands by touch and keeps tempo and audio selections", async ({ page }) => {
  test.skip(!mobile(), "Phone practice console");
  await page.goto("/songs/o-come-all-you-unfaithful");
  await expect(position(page)).toBeEnabled();
  const reader = page.locator(".sb-page");
  const dock = page.locator(".sb-dock");
  const tools = dock.getByRole("button", { name: "Tools", exact: true });
  await expect(dock.getByRole("button")).toHaveCount(2);
  await expect(tools).toHaveAttribute("aria-expanded", "false");

  const guitar = button(page, "Chord audio");
  const piano = button(page, "Melody audio");
  await expect(guitar).toHaveAttribute("aria-pressed", "true");
  await expect(piano).toHaveAttribute("aria-pressed", "true");
  await piano.tap();
  await expect(piano).toHaveAttribute("aria-pressed", "false");
  await expect(guitar).toHaveAttribute("aria-pressed", "true");
  await piano.tap();
  await guitar.tap();
  await expect(guitar).toHaveAttribute("aria-pressed", "false");
  await expect(piano).toHaveAttribute("aria-pressed", "true");

  const tempo = page.locator(".sb-tempo-toggle:visible");
  const slider = page.getByRole("slider", { name: "Practice tempo" });
  const grid = page.locator(".sb-tool-grid");
  await tools.tap();
  await expect(reader).toHaveAttribute("data-console", "false");
  await expect(tempo).toHaveAttribute("aria-expanded", "false");
  await expect(slider).toBeHidden();
  const keys = await checkPracticeKeys(page);
  for (const name of ["Listen", "Rhythm", "Tabs", "Chord Shapes"]) await expect(tool(page, name)).toBeVisible();
  await swipeDrawer(page, -120);
  await expect(reader).toHaveAttribute("data-console", "true");
  await expect(button(page, "Collapse to quick drawer")).toBeVisible();
  await expect(tempo).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => keys.evaluateAll(items => {
    const boxes = items.map(item => item.getBoundingClientRect());
    return boxes.every(box => box.width >= 80 && box.height >= 70) &&
      boxes[0].y === boxes[2].y && boxes[3].y === boxes[5].y && boxes[3].y >= boxes[0].bottom;
  })).toBe(true);
  await expect(grid).toBeInViewport({ ratio: 1 });
  await tempo.tap();
  await button(page, "Decrease tempo by 5 percentage points").tap();
  await expect(slider).toHaveValue("95");
  await expect(slider).toHaveAttribute("aria-valuetext", "95%, 53.2 BPM");
  await swipeDrawer(page, 115);
  await expect(reader).toHaveAttribute("data-console", "false");
  await expect(tools).toHaveAttribute("aria-expanded", "true");
  await swipeDrawer(page, 115);
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  await expect(guitar).toHaveAttribute("aria-pressed", "false");
  await tools.tap();
  await expect(tempo).toHaveAttribute("aria-expanded", "false");
  await expect(tempo).toContainText("95%");
  await expect(tempo).toContainText("53.2 BPM");
  await tempo.tap();
  await expect(slider).toHaveAttribute("aria-valuetext", "95%, 53.2 BPM");
  await tempo.tap();
  await button(page, "Expand practice tools").tap();
  await expect(reader).toHaveAttribute("data-console", "true");
  await button(page, "Close practice tools").tap();
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  await tools.tap();
  await swipeDrawer(page, -100, ".sb-palette");
  await expect(reader).toHaveAttribute("data-console", "true");
  await expect(dock).toHaveAttribute("data-source", "Melody");
});

test("mobile practice controls fit a narrow screen without sacrificing touch targets", async ({ page }) => {
  test.skip(!mobile(), "Phone practice console");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/songs/hallelujah");
  await expect(position(page)).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  await drawer(page, true);
  const controls = page.locator(".sb-palette button:visible, .sb-tool-grid button:visible, .sb-tempo-toggle:visible");
  for (const full of [false, true]) {
    if (full) await button(page, "Expand practice tools").tap();
    await expect(page.locator(".sb-page")).toHaveAttribute("data-console", String(full));
    await expect.poll(() => controls.evaluateAll(items => {
      const boxes = items.map(item => item.getBoundingClientRect());
      return boxes.length >= 11 && boxes.every((box, i) =>
        box.width >= 44 && box.height >= 44 && box.x >= 0 && box.right <= innerWidth + 1 &&
        boxes.slice(0, i).every(other => box.right <= other.x || other.right <= box.x ||
          box.bottom <= other.y || other.bottom <= box.y));
    })).toBe(true);
    await expect(page.locator(".sb-tool-grid")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await tool(page, "Chord Shapes").tap();
  await expect(page.locator(".sb-shape-choices")).toBeVisible();
  await button(page, "Back to practice tools").tap();
  await expect(tool(page, "Listen")).toBeVisible();
});

test("all songs have compact chords, playable practice tools and printable sheets", async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.goto("/songs");
  const catalog = page.locator(".sb-catalog li a");
  await expect(catalog).toHaveCount(21);
  const paths = await catalog.evaluateAll(links => links.map(link => link.getAttribute("href")!));
  let examples = 0;
  for (const path of paths) {
    await test.step(path, async () => {
      await page.goto(path);
      const panel = page.getByRole("tabpanel");
      await expect(page.getByRole("tab")).toHaveCount(2);
      await expect(tab(page, "Chords")).toHaveAttribute("aria-selected", "true");
      await expect(panel.locator(".sb-line b").first()).toBeVisible();
      await expect(page.locator("article.sb-paper")).toHaveCSS("color-scheme", "dark");
      await expect(page.locator(".sb-page iframe")).toHaveCount(0);
      await expect(button(page, "Start playback")).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      const gaps = await panel.locator(".sb-columns > div > section + section").evaluateAll(sections =>
        sections.map(section => section.getBoundingClientRect().top - section.previousElementSibling!.getBoundingClientRect().bottom));
      expect(Math.max(...gaps)).toBeLessThan(32);
      expect(Math.min(...gaps)).toBeGreaterThan(0);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1);
      if (info.project.name === "desktop") await checkPrint(page, "Chords");

      await tab(page, "Sheet Music").click();
      await expect(panel).toHaveAccessibleName("Sheet Music");
      await expect(panel.locator(".sb-staff g.abcjs-note").first()).toBeVisible();
      await button(page, "Play melody").click();
      await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(.05);
      await drawer(page, true);
      await expect(button(page, "Print Sheet Music")).toBeEnabled();
      await tool(page, "Rhythm").click();
      await expect(page.locator(".sb-patterns svg").first()).toBeVisible();
      if (mobile()) await expect(page.locator(".sb-tools .sb-print")).toHaveAccessibleName("Print Rhythm");
      await button(page, "Play rhythm").click();
      await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Rhythm");
      await expect(button(page, "Pause rhythm")).toBeVisible();
      await button(page, "Pause playback").click();
      if (mobile()) await button(page, "Back to practice tools").click();
      await tool(page, "Tabs").click();
      await expect(page.locator(".sb-parts pre").first()).toBeVisible();
      await expect(button(page, "Print Guitar Tab")).toBeEnabled();
      if (info.project.name === "desktop") await checkPrint(page, "Rhythm");
      for (const example of await page.locator("#sb-tool-Tabs .sb-action").all()) {
        await example.click();
        await expect(example).toHaveText("Pause");
        await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Tabs");
        await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(.05);
        examples++;
      }
      await drawer(page, false);
      await expect(button(page, "Pause playback")).toBeInViewport();
      await button(page, "Pause playback").click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.locator(".sb-page [role=alert]")).toHaveCount(0);
    });
  }
  expect(examples).toBe(60);
});

test("Going Home offers the complete chart and matching rehearsal downloads", async ({ page }) => {
  await page.goto("/songs/going-home");
  await expect(page.locator(".sb-columns .sb-line")).toHaveCount(29);
  await expect(page.locator(".sb-columns .sb-line b")).toHaveCount(87);
  await drawer(page, true);
  await tool(page, "Listen").click();
  await expect(page.locator("#sb-tool-Listen iframe")).toHaveAttribute("src", /embed\/PPvcUZAoQmM\?/);
  await expect(page.locator(".sb-player-info")).toContainText("In G, no capo");
  if (mobile()) await button(page, "Back to practice tools").click();
  else await tool(page, "Listen").click();
  await tool(page, "Song resources").click();
  const links = page.locator("#sb-tool-Resources");
  await expect(links.getByRole("link", { name: /Video score in G/ })).toHaveAttribute("href",
    "https://www.rickyvaladez.com/api/download/going-home");
  for (const [label, file, signature] of [
    ["Piano and guitar", "going-home.mp3", "ID3"],
    ["Piano melody only", "going-home-melody.mp3", "ID3"],
    ["Guitar backing only", "going-home-guitar.mp3", "ID3"],
    ["MIDI", "going-home.mid", "MThd"],
    ["MusicXML", "going-home.musicxml", "<?xml"],
    ["Set8", "set8-chords.pdf", "%PDF"],
  ]) {
    const href = "/songbook/going-home/" + file;
    await expect(links.getByRole("link", { name: new RegExp(label) })).toHaveAttribute("href", href);
    const response = await page.request.get(href);
    expect(response.ok()).toBe(true);
    expect((await response.body()).subarray(0, signature.length).toString()).toBe(signature);
  }
});

test("Christmas resources open the correct arrangements and printable bell parts", async ({ page }) => {
  for (const slug of ["christmas-bells", "silver-bells"]) {
    await page.goto("/songs/" + slug);
    const guide = page.locator(".sb-heading").getByRole("link", { name: /Handbell guide/ });
    const href = "/songbook/" + slug + "-handbells.html";
    await expect(guide).toHaveAttribute("href", href);
    await drawer(page, true);
    await tool(page, "Song resources").click();
    const links = page.locator("#sb-tool-Resources");
    await expect(links.getByRole("link", { name: /Ultimate Guitar/ })).toBeVisible();
    await expect(links.getByRole("link", { name: /handbell guide/ })).toHaveAttribute("href", href);
    await page.goto(href);
    const bell = page.getByRole("checkbox", { name: "G4" });
    await bell.check();
    await expect(page.locator("td .selected").first()).toHaveText("G4");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g), slug).toHaveLength(1);
  }
  await page.goto("/songs/marys-lullaby");
  await drawer(page, true);
  await tool(page, "Song resources").click();
  const links = page.locator("#sb-tool-Resources");
  await expect(links.getByRole("link", { name: /Lyrics/ })).toHaveAttribute("href", /childrens-songbook\/marys-lullaby/);
  await expect(links.getByRole("link", { name: /Ultimate Guitar/ })).toHaveCount(0);
  await page.goto("/songs/when-joseph-went-to-bethlehem");
  await tab(page, "Sheet Music").click();
  // At capo 3 the printed A7 sounds from an F#7 shape. The chart also
  // uses an A7 shape elsewhere for concert C7.
  const dominant = page.locator(".abcjs-chord").filter({ hasText: /^A7$/ }).first();
  await expect(dominant).toHaveAttribute("data-shape", "F#7");
  const tiedChange = page.locator('.abcjs-chord[data-seek="286"]');
  await expect(tiedChange).toHaveText("C7");
  await expect(tiedChange).toHaveAttribute("data-shape", "A7");
});

test("note highlighting, shared position, independent tabs and keyboard navigation", async ({ page }) => {
  await page.goto("/songs/away-in-a-manger");
  await tab(page, "Chords").press("ArrowRight");
  await expect(tab(page, "Sheet Music")).toBeFocused();
  await page.getByLabel("Melody section").selectOption({label:"Verse 1"});
  await button(page, "Chord audio").click();
  await button(page, "Play melody").click();
  const head = page.locator("g.sb-playing-note");
  await expect(head).toHaveCount(1);
  await expect(head).toBeInViewport();
  await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(.7);
  await button(page, "Pause playback").click();
  const paused = await position(page).inputValue();
  await switchMode(page, "Rhythm");
  await expect(button(page, "Melody audio")).toBeDisabled();
  await expect(head).toHaveCount(0);
  await expect(button(page, "Start playback")).toBeVisible();
  await expect(position(page)).toHaveValue(paused);
  await button(page, "Start playback").click();
  await switchMode(page, "Melody");
  await expect(button(page, "Melody audio")).toBeEnabled();
  await expect(button(page, "Chord audio")).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(Number(paused));
  await expect(head).toHaveCount(1);
  await button(page, "Chord audio").click();
  await tab(page, "Sheet Music").press("Home");
  await expect(button(page, "Pause playback")).toBeVisible();
  await tab(page, "Chords").press("End");
  await expect(head).toHaveCount(1);
  await drawer(page, true);
  await tool(page, "Tabs").click();
  const example = page.locator("#sb-tool-Tabs .sb-action").first();
  await example.click();
  await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(.3);
  await button(page, "Pause playback").click();
  const saved = await position(page).inputValue();
  await drawer(page, false);
  await expect(button(page, "Melody audio")).toBeDisabled();
  await expect(button(page, "Chord audio")).toBeDisabled();
  await button(page, "Play melody").click();
  expect(Number(await position(page).inputValue())).toBeGreaterThanOrEqual(Number(paused));
  await drawer(page, true);
  if (mobile()) await tool(page, "Tabs").click();
  await example.click();
  expect(Number(await position(page).inputValue())).toBeGreaterThanOrEqual(Number(saved));
  await page.keyboard.press("Escape");
  await drawer(page, false);
  await page.getByRole("link", { name: /^Next song/ }).click();
  await expect(tab(page, "Chords")).toHaveAttribute("aria-selected", "true");
  await expect(button(page, "Start playback")).toBeEnabled();
  await expect(position(page)).toHaveValue("0");
  await expect(page.locator(".sb-page iframe")).toHaveCount(0);
});

test("a pending melody cannot take playback back from a tab example", async ({ page }) => {
  let release!: () => void;
  const holdPiano = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/songbook/piano-*.mp3", async route => {
    await holdPiano;
    await route.continue();
  });
  await page.goto("/songs/away-in-a-manger");
  await button(page, "Start playback").click();
  await expect(page.locator(".sb-now")).toContainText("Loading");
  await drawer(page, true);
  await tool(page, "Tabs").click();
  await page.locator("#sb-tool-Tabs .sb-action").first().click();
  await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(.1);
  await button(page, "Pause playback").click();
  const saved = await position(page).inputValue();
  const finished = page.waitForResponse("**/songbook/piano-*.mp3");
  release();
  await finished;
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Tabs");
  await expect(button(page, "Start playback")).toBeVisible();
  await expect(position(page)).toHaveValue(saved);
});

// Reproduce iframe events without relying on network, ads or cookie prompts.
// Run the same transitions with the actual YouTube player on the release preview.
test("a native video start silences practice and keeps the same visible embed", async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/embed/**", route => route.fulfill({
    contentType: "text/html", body: '<button onclick="parent.postMessage(1, \'*\')">Play video</button>',
  }));
  await page.route("https://www.youtube.com/iframe_api", route => route.fulfill({
    contentType: "application/javascript", body: `
      window.YT = { Player: class {
        constructor(frame, {events}) {
          this.state = -1;
          this.time = 12;
          this.change = data => {this.state = data; events.onStateChange({data})};
          this.native = e => {if (e.source === frame.contentWindow) this.change(e.data)};
          addEventListener("message", this.native);
          queueMicrotask(() => events.onReady({target:this}));
        }
        getCurrentTime(){return this.time}
        getDuration(){return 140}
        getPlayerState(){return this.state}
        playVideo(){this.change(1)}
        pauseVideo(){this.change(2)}
        seekTo(seconds){this.time = seconds}
        destroy(){removeEventListener("message", this.native)}
      }};
      window.onYouTubeIframeAPIReady();`,
  }));
  await page.goto("/songs/away-in-a-manger");
  await button(page, "Start playback").click();
  await drawer(page, true);
  await tool(page, "Listen").click();
  const frame = page.locator(".sb-listen iframe");
  const original = await frame.elementHandle();
  if (!mobile()) {
    await page.setViewportSize({ width: 1024, height: 650 });
    await button(page, "Tempo 100%").click();
    const shapes = tool(page, "Chord Shapes");
    await shapes.scrollIntoViewIfNeeded();
    await expect(shapes).toBeInViewport({ ratio: 1 });
    const box = (await shapes.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await page.locator(".sb-dock").boundingBox())!.y);
    await button(page, "Tempo 100%").click();
    await frame.scrollIntoViewIfNeeded();
  }
  await frame.contentFrame().getByText("Play video").click();
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source","YouTube");
  await expect(button(page, "Chord audio")).toBeDisabled();
  await expect(button(page, "Melody audio")).toBeDisabled();
  await expect(page.locator(".sb-tempo-toggle")).toHaveCount(0);
  await expect(position(page)).toHaveValue("12");
  if (mobile()) await button(page, "Back to practice tools").click();
  else await tool(page, "Listen").click();
  await drawer(page, false);
  await tab(page,"Sheet Music").click();
  await expect(frame).toBeInViewport({ratio:1});
  const bounds = await frame.boundingBox();
  expect(Math.min(bounds!.width, bounds!.height)).toBeGreaterThanOrEqual(200);
  await page.evaluate(() => window.scrollTo({top: document.body.scrollHeight, behavior: "instant"}));
  await expect(frame).toBeInViewport({ratio:1});
  if (await page.locator(".sb-drawer-trigger").isVisible()) {
    for (const [width, height] of [[320,568], [568,320], [390,844]]) {
      await page.setViewportSize({ width, height });
      await drawer(page, true);
      await expect(frame).toBeInViewport({ ratio: 1 });
      const guide = (await button(page, "Guided practice").boundingBox())!;
      const listen = (await tool(page, "Listen").boundingBox())!;
      expect(guide.y + guide.height).toBeLessThanOrEqual(listen.y);
      const size = await frame.boundingBox();
      expect(Math.min(size!.width, size!.height)).toBeGreaterThanOrEqual(200);
      await drawer(page, false);
      await expect(frame).toBeInViewport({ ratio: 1 });
    }
  }
  await button(page, "Pause playback").click();
  await button(page, "Start playback").click();
  await expect(frame).toBeInViewport();
  await page.evaluate(() => window.scrollTo({top: 0, behavior:"instant"}));
  await button(page, "Play melody").click();
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source","Melody");
  await expect(frame).toBeHidden();
  await drawer(page, true);
  await tool(page, "Listen").click();
  expect(await frame.evaluate((node, first) => node === first, original)).toBe(true);
});

test("the chord sheet follows playback through seeks, solos, repeats and view changes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/songs/away-in-a-manger");
  await button(page, "Start playback").click();
  const current = page.locator(".sb-columns [aria-current=step]");
  const chord = page.locator(".sb-columns .sb-current-chord");
  const dock = page.locator(".sb-dock");
  const liveChord = dock.locator(".sb-live-chord");
  const seek = async (seconds: number) => {
    await position(page).evaluate((input, next) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(input, String(next));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, seconds);
  };
  async function visibleLine() {
    await expect.poll(() => current.evaluate(element => {
      const box = element.getBoundingClientRect();
      return box.top >= document.querySelector(".sb-controls")!.getBoundingClientRect().bottom &&
        box.bottom <= document.querySelector(".sb-dock")!.getBoundingClientRect().top;
    })).toBe(true);
  }
  await expect(chord).toHaveText("D");
  await expect(liveChord).toHaveText(["D"]);
  await expect(page.locator(".sb-controls .sb-live-chord")).toHaveCount(0);
  await expect(current).toHaveClass("sb-changes");
  await seek(15);
  await expect(current).toContainText("manger");
  await expect(current.locator("mark").first()).toBeVisible();
  await expect(chord).toHaveText("G");
  await expect(liveChord).toHaveText("G");
  await visibleLine();

  await seek(89);
  await expect(current.locator("..").locator("h2")).toHaveText("Dobro solo");
  await expect(current.locator("mark")).toHaveCount(0);
  await visibleLine();
  if (mobile()) {
    await drawer(page, true);
    await seek(132);
    await expect.poll(() => current.evaluate(line => {
      const rect = line.getBoundingClientRect();
      return rect.top >= document.querySelector(".sb-controls")!.getBoundingClientRect().bottom &&
        rect.bottom <= document.querySelector(".sb-tools")!.getBoundingClientRect().top;
    })).toBe(true);
    await drawer(page, false);
  }
  await switchMode(page, "Rhythm");
  await expect(dock).toHaveAttribute("data-source", "Rhythm");
  await seek(132);
  // The A7 splits the printed word across two adjacent chord cells.
  await expect(current).toContainText("aA7sleep");
  await visibleLine();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await seek(15);
  await expect(current).toContainText("manger");
  await visibleLine();
  await button(page, "Pause playback").click();
  const saved = await current.innerText();
  const pausedChord = await liveChord.innerText();
  await switchMode(page, "Melody");
  await expect(current).toHaveText(saved, { useInnerText: true });
  await tab(page, "Sheet Music").click();
  await expect(page.locator(".sb-current-lyric")).toHaveCount(1);
  await expect(page.locator(".sb-staff .sb-current-chord")).toHaveCount(1);
  await expect(liveChord).toBeVisible();
  await expect(liveChord).toHaveAccessibleName("Jump to current chord " + pausedChord);
  const play = (await dock.locator(".sb-transport-play").boundingBox())!;
  const box = (await liveChord.boundingBox())!;
  const gap = box.x - (play.x + play.width);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(play.width);
  expect(Math.abs(box.y + box.height / 2 - (play.y + play.height / 2))).toBeLessThan(play.height / 2);
  await switchMode(page, "Rhythm");
  await expect(page.locator(".sb-current-lyric")).toHaveCount(1);
  await tab(page, "Chords").click();
  await expect(current).toHaveText(saved, { useInnerText: true });
  await drawer(page, true);
  await tool(page, "Tabs").click();
  await page.locator("#sb-tool-Tabs .sb-action").first().click();
  await expect(current).toHaveCount(0);
  await expect(chord).toHaveCount(0);
  await expect(liveChord).toHaveCount(0);
});

test("chord previews do not seek, and chord and split-word clicks keep the play state", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/songs/mary-did-you-know");
  const chord = page.locator(".sb-line b[data-shape=G][data-seek]").first();
  const tip = page.getByRole("tooltip");
  await chord.scrollIntoViewIfNeeded();
  if (info.project.name === "mobile") {
    const client = await page.context().newCDPSession(page);
    const rect = (await chord.boundingBox())!;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: rect.x + rect.width/2, y: rect.y + rect.height/2 }],
    });
    await expect(tip).toBeVisible();
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
  } else {
    await chord.hover();
  }
  await expect(tip.getByRole("img")).toHaveAccessibleName(/G chord.*low E fret 3.*high E fret 3/);
  await expect(tip).toBeInViewport({ ratio: 1 });
  await expect(position(page)).toHaveValue("0");
  if (info.project.name === "mobile") await chord.tap();
  else await chord.click();
  await expect(position(page)).toHaveValue("4.24");
  await expect(button(page, "Start playback")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);

  const baby = page.locator(".sb-line").nth(4).locator('[aria-label="Jump to baby"]');
  await expect(baby).toHaveCount(2);
  await baby.last().click();
  await expect(position(page)).toHaveValue("26.82");
  await chord.press("Enter");
  await expect(position(page)).toHaveValue("4.24");
  await baby.first().press("Space");
  await expect(position(page)).toHaveValue("26.82");

  await switchMode(page, "Rhythm");
  await button(page, "Start playback").click();
  await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(26.9);
  await chord.click();
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Rhythm");
  await expect(button(page, "Pause playback")).toBeVisible();
  await expect.poll(async () => Number(await position(page).inputValue())).toBeLessThan(8);
  await button(page, "Pause playback").click();
  await tab(page, "Sheet Music").click();
  const lyric = page.locator(".abcjs-lyric tspan[data-seek]").nth(15);
  await lyric.click();
  await expect(position(page)).toHaveValue("3.53");
  await expect(lyric).toHaveClass(/sb-current-lyric/);
});

test("capo diagrams and section jumps use the written arrangement", async ({ page }) => {
  await page.goto("/songs/hallelujah");
  await tab(page, "Sheet Music").click();
  await page.getByLabel("Melody section").selectOption({ label: "Verse 3" });
  const chord = page.locator(".abcjs-chord[data-shape=C]").first();
  await chord.focus();
  await expect(page.getByRole("tooltip").getByRole("img")).toHaveAccessibleName(/C chord.*capo at fret 1/i);
  await chord.press("Enter");
  await expect(page.getByLabel("Melody section").locator("option:checked")).toHaveText("Verse 3");
  await expect(position(page)).toHaveValue("0.87");
  await tab(page, "Chords").click();
  await page.locator(".sb-changes b").nth(1).click();
  await expect(position(page)).toHaveValue("1.74");
  await tab(page, "Sheet Music").click();
  await expect(page.getByLabel("Melody section").locator("option:checked")).toHaveText("Full song");
  await drawer(page, true);
  await tool(page, "Rhythm").click();
  await page.locator(".sb-bars b").nth(3).click();
  await expect(position(page)).toHaveValue("5.22");
});

test("a mixed loop wraps, stays in time across modes and clears without stopping", async ({ page }, info) => {
  await page.goto("/songs/mary-did-you-know");
  const line = page.locator(".sb-line").first();
  const first = line.locator("b[data-shape=Am]");
  const end = line.locator("[data-word=know]");
  const progress = position(page);
  await expect(progress).toBeEnabled();
  const original = await progress.getAttribute("max");
  await startLoop(page);
  await expect(page.getByRole("status")).toContainText("Pick a starting");
  if (info.project.name === "mobile") {
    await first.tap();
    await end.tap();
  } else {
    await first.press("Enter");
    await expect(first).toHaveAttribute("data-loop", "start");
    await end.press("Space");
  }
  await expect(button(page, "Pause playback")).toBeVisible();
  await drawer(page, true);
  await expect(button(page, "Loop")).toHaveAttribute("aria-pressed", "true");
  await drawer(page, false);
  await expect(end).toHaveAttribute("data-loop", "end");
  // Both marks start on the same beat. Include "know" for six eighths.
  expect(Number(await progress.getAttribute("max"))).toBeCloseTo(6 * 30 / 85);
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(.2);
  await button(page, "Pause playback").click();
  const paused = await progress.inputValue();
  await switchMode(page, "Rhythm");
  await expect(progress).toHaveValue(paused);
  await button(page, "Start playback").click();
  // The default one-second polling interval can skip the end of this two-second loop.
  const loopPosition = async () => Number(await progress.inputValue());
  await expect.poll(loopPosition, { intervals: [100] }).toBeGreaterThan(1.4);
  await expect.poll(loopPosition, { intervals: [100] }).toBeLessThan(.8);
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Rhythm");
  await expect(line.locator("mark")).toHaveText("know");
  await button(page, "Clear loop").click();
  await expect(page.locator("[data-loop]")).toHaveCount(0);
  await expect(progress).toHaveAttribute("max", original!);
  await expect(button(page, "Pause playback")).toBeVisible();
  await button(page, "Pause playback").click();
  await startLoop(page);
  await first.click();
  await page.keyboard.press("Escape");
  await drawer(page, true);
  await expect(button(page, "Loop")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-loop]")).toHaveCount(0);
});

test("single words, score notes and rhythm cells can be selected for practice", async ({ page }) => {
  await page.goto("/songs/mary-did-you-know");
  const length = async () => Number(await position(page).getAttribute("max"));
  await startLoop(page);
  const baby = page.locator(".sb-line").nth(4).locator("[data-word=baby]");
  await baby.first().dblclick();
  await expect(page.locator("[data-loop=both]")).toHaveCount(2);
  await expect(button(page, "Pause playback")).toBeVisible();
  await tab(page, "Sheet Music").click();
  await expect(page.locator(".abcjs-note[data-loop]").first()).toBeAttached();
  const sections = page.getByLabel("Melody section");
  await expect(sections).toHaveValue("loop");
  await sections.selectOption({ label: "Full song" });
  await drawer(page, true);
  await expect(button(page, "Loop")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Loop").click();
  // Every note has multiple verse rows. Select the first verse on both notes.
  const notes = page.locator(".abcjs-note");
  await notes.first().locator(".abcjs-lyric tspan[data-seek]").first().press("Enter");
  await notes.nth(3).locator(".abcjs-lyric tspan[data-seek]").first().press("Enter");
  await expect(button(page, "Clear loop")).toBeVisible();
  expect(await length()).toBeCloseTo(4 * 30 / 85);
  await button(page, "Clear loop").click();
  await drawer(page, true);
  await tool(page, "Rhythm").click();
  await button(page, "Play rhythm").click();
  await button(page, "Loop").click();
  const bars = page.locator(".sb-bars b");
  await bars.nth(1).click();
  await bars.first().click();
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Rhythm");
  await expect(button(page, "Pause playback")).toBeVisible();
  expect(await length()).toBeCloseTo(16 * 30 / 85);
  await expect(bars.first()).toHaveAttribute("data-loop", "start");
  await expect(bars.nth(1)).toHaveAttribute("data-loop", "end");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("practice tempo keeps the loop and musical position through playback, pauses and mode changes", async ({ page }) => {
  await page.goto("/songs/mary-did-you-know");
  const speed = page.getByRole("slider", { name: "Practice tempo" });
  const progress = position(page);
  const seconds = async () => Number(await progress.inputValue());
  const length = async () => Number(await progress.getAttribute("max"));
  const plus = button(page, "Increase tempo by 5 percentage points");
  const minus = button(page, "Decrease tempo by 5 percentage points");
  await expect(progress).toBeEnabled();
  const full = await length();
  await drawer(page, true);
  const dock = page.locator(".sb-dock");
  const dockHeight = (await dock.boundingBox())!.height;
  const tempo = page.locator("#sb-tools .sb-tempo-toggle");
  await expect(dock.locator(".sb-tempo")).toHaveCount(0);
  await expect(page.locator("#sb-tools .sb-tempo")).toHaveCount(1);
  await expect(tempo).toHaveAttribute("aria-expanded", "false");
  await expect(tempo).toContainText("85 BPM");
  await expect(tempo).toContainText("100%");
  await expect(speed).toBeHidden();
  if (!mobile()) {
    const keys = (await page.locator("#sb-tools .sb-palette").boundingBox())!;
    const row = (await tempo.boundingBox())!;
    const listen = (await tool(page, "Listen").boundingBox())!;
    expect(row.y).toBeGreaterThanOrEqual(keys.y + keys.height);
    expect(row.y - (keys.y + keys.height)).toBeLessThan(row.height);
    expect(row.y + row.height).toBeLessThanOrEqual(listen.y);
  }
  await button(page, "Tempo 100%").click();
  await expect(tempo).toHaveAttribute("aria-expanded", "true");
  await expect(speed).toBeVisible();
  expect((await dock.boundingBox())!.height).toBe(dockHeight);
  await expect(plus).toBeDisabled();
  await speed.press("Home");
  await expect(speed).toHaveAttribute("aria-valuetext", "50%, 42.5 BPM");
  await expect(minus).toBeDisabled();
  expect(await length()).toBeCloseTo(full * 2);
  await speed.press("Escape");
  await expect(tempo).toBeFocused();
  await expect(tempo).toHaveAttribute("aria-expanded", "false");
  await expect(tempo).toContainText("42.5 BPM");
  await expect(tempo).toContainText("50%");
  await tempo.press("Enter");
  await expect(speed).toHaveValue("50");
  await button(page, "Loop").click();
  const line = page.locator(".sb-line").first();
  await line.locator("b").first().click();
  await line.locator("[data-word=boy]").click();
  const original = 15 * 30 / 85;
  expect(await length()).toBeCloseTo(original * 2);
  await expect.poll(seconds).toBeGreaterThan(.35);
  if (mobile()) {
    await drawer(page, true);
    await button(page, "Tempo 50%").click();
  }
  await plus.click();
  await expect(speed).toHaveValue("55");
  await expect(button(page, "Pause playback")).toBeVisible();
  expect(await seconds()).toBeGreaterThan(.25);
  expect(await length()).toBeCloseTo(original / .55);
  await button(page, "Pause playback").click();
  const beat = await seconds() * .55;
  await switchMode(page, "Rhythm");
  await speed.press("ArrowRight");
  await expect(speed).toHaveValue("56");
  await minus.click();
  await expect(speed).toHaveValue("51");
  await button(page, "Reset to original tempo").click();
  await expect(speed).toHaveValue("100");
  expect(await length()).toBeCloseTo(original);
  expect(Math.abs(await seconds() - beat)).toBeLessThan(.015);
  await expect(button(page, "Start playback")).toBeVisible();
  await expect(line.locator("[data-loop=start]")).toHaveText("Am");
  await expect(line.locator("[data-loop=end]")).toHaveText("boy");
  await speed.press("Escape");
  await expect(speed).toBeHidden();
  await expect(button(page, "Tempo 100%")).toBeFocused();
  await expect(button(page, "Clear loop")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("chord pins survive animation, changing views and cue hiding", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/songs/as-the-world-caves-in");
  await expect(position(page)).toBeEnabled();
  await drawer(page, true);
  const shapes = tool(page, "Chord Shapes");
  const pins = page.getByRole("group", { name: "Pinned fretboards" });
  await shapes.click();
  for (const name of ["C6", "C#m7b5"]) {
    const choice = page.locator(".sb-shape-choices").getByRole("button", { name, exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
  }
  await expect(pins.getByRole("img")).toHaveCount(2);
  if (mobile()) await button(page, "Back to practice tools").click();
  else await shapes.click();
  await shapes.click();
  await page.getByLabel("Animate chord changes").check();
  await expect(page.locator(".sb-shape-preview svg")).toHaveCount(2);
  await expect(page.locator(".sb-finger-motion:visible")).toHaveCount(0);
  await expect(pins.getByRole("img")).toHaveCount(2);
  await button(page, "Play from memory").click();
  await button(page, "Perform").click();
  const chord = page.locator(".sb-line b[data-shape=C6]").first();
  await expect(chord).toHaveAttribute("aria-label", /^Jump to chord \d+$/);
  await chord.press("Enter");
  await expect(page.locator(".sb-live-chord")).toHaveCount(0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(page.locator(".sb-shape-pins svg")).toHaveCount(0);
  await tab(page, "Sheet Music").click();
  const syllable = page.locator(".abcjs-lyric tspan[data-seek]").first();
  await expect(syllable).toHaveAttribute("aria-label", "Jump to syllable");
  await expect(syllable).toHaveCSS("opacity", "0");
  await tab(page, "Chords").click();
  if (info.project.name === "desktop") await checkPrint(page, "Chords");
  await button(page, "Show all").click();
  await expect(chord).toHaveAttribute("aria-label", "Jump to C6 chord");
  await drawer(page, true);
  if (mobile()) await shapes.click();
  await expect(pins.getByRole("img")).toHaveCount(2);
  await page.locator(".sb-shape-choices").getByRole("button", { name: "C6", exact: true }).click();
  await expect(pins.getByRole("img")).toHaveCount(1);
  await expect(pins.getByRole("img")).toHaveAccessibleName(/C#m7b5/);
});

test("guided practice reuses one loop for shapes, voice, automatic tempo and recall", async ({ page }) => {
  await page.goto("/songs/mary-did-you-know");
  const speed = page.getByRole("slider", { name: "Practice tempo" });
  const line = page.locator(".sb-line").first();
  const first = line.locator("b[data-shape=Am]");
  const last = line.locator("[data-word=know]");
  const next = button(page, "Next skill");
  const stage = page.locator(".sb-lesson-name");
  await expect(position(page)).toBeEnabled();
  await drawer(page, true);
  const guide = button(page, "Guided practice");
  await expect(guide).toHaveAttribute("aria-pressed", "false");
  await guide.click();
  await expect(stage).toContainText("Choose a passage");
  await drawer(page, true);
  await expect(guide).toHaveAttribute("aria-pressed", "true");
  await drawer(page, false);
  await first.click();
  await last.click();
  await button(page, "Pause playback").click();
  await expect(page.getByLabel("Animate chord changes")).toBeChecked();
  await expect(page.locator(".sb-shape-preview")).toBeVisible();
  await drawer(page, false);
  await next.click();
  await expect(page.locator(".sb-coordination-head")).toContainText("know");
  await expect(page.locator(".sb-beat[aria-current=step]")).toHaveCount(1);
  await next.click();
  await expect(page.getByLabel("Auto tempo")).toBeChecked();
  await button(page, "Decrease tempo by 5 percentage points").click();
  await page.getByLabel("Loops per tempo increase").selectOption("1");
  await button(page, "Hold").click();
  await expect(page.locator(".sb-ramp-actions")).toContainText("Holding 95%");
  await button(page, "Resume").click();
  await position(page).press("Home");
  await button(page, "Start playback").click();
  await expect(speed).toHaveValue("100", { timeout: 6500 });
  await expect(stage).toContainText("Build speed");
  await button(page, "Expand loop").click();
  await expect(button(page, "Original loop")).toBeVisible();
  const duration = async () => Number(await position(page).getAttribute("max"));
  expect(await duration()).toBeGreaterThan(6 * 30 / 85);
  await switchMode(page, "Rhythm");
  await button(page, "Original loop").click();
  await expect(button(page, "Expand loop")).toBeVisible({ timeout: 10000 });
  expect(await duration()).toBeCloseTo(6 * 30 / 85);
  await button(page, "Pause playback").click();
  await drawer(page, false);
  await next.click();
  await button(page, "Recall").click();
  await expect(first).not.toHaveAttribute("data-masked", "true");
  await expect(line.locator("b[data-shape=G]")).toHaveAttribute("data-masked", "true");
  await button(page, "Memorize").click();
  await expect(line.locator("[data-word='Mary,']")).not.toHaveAttribute("data-masked", "true");
  await expect(last).toHaveAttribute("data-masked", "true");
  await button(page, "Perform").click();
  await expect(line.locator("[data-word='Mary,']")).toHaveAttribute("data-masked", "true");
  await expect(page.locator(".sb-loop-guide")).not.toContainText(/Am|know/);
  await button(page, "Hint").click();
  await expect(last).not.toHaveAttribute("data-masked", "true");
  await button(page, "Start playback").click();
  await expect(last).toHaveAttribute("data-masked", "true");
  await button(page, "Finish").click();
  await expect(first).toHaveAttribute("data-loop", "start");
  await expect(last).toHaveAttribute("data-loop", "end");
  await expect(page.locator(".sb-line [data-masked]")).toHaveCount(0);
  await expect(button(page, "Pause playback")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the second refrain stays selected across hints, sheet seeks and a tab interruption", async ({ page }, info) => {
  await page.goto("/songs/i-stand-all-amazed");
  await tab(page, "Sheet Music").click();
  await page.getByLabel("Melody section").selectOption({ label: "Chorus 2" });
  await tab(page, "Chords").click();
  const line = page.locator(".sb-line").filter({ has: page.locator("[data-word=Care]") });
  const start = line.locator("[data-word=Care]");
  const end = line.locator("[data-word=die]");
  await startLoop(page);
  await start.click();
  await end.click();
  await button(page, "Pause playback").click();
  await expect(page.locator(".sb-now")).toContainText("Chorus 2");
  const max = await position(page).getAttribute("max");
  await drawer(page, true);
  await tool(page, "Tabs").click();
  await page.locator("#sb-tool-Tabs .sb-action").first().click();
  await drawer(page, false);
  await expect(page.locator(".sb-dock")).toHaveAttribute("data-source", "Tabs");
  await button(page, "Resume rhythm").click();
  await button(page, "Pause playback").click();
  await expect(page.locator(".sb-now")).toContainText("Chorus 2");
  await drawer(page, true);
  await button(page, "Play from memory").click();
  for (const stage of ["Recall", "Memorize", "Perform"]) await button(page, stage).click();
  await button(page, "Hint").click();
  await expect(line.locator("[data-masked]")).toHaveCount(0);
  await button(page, "Hint").click();
  await expect(start).toHaveAttribute("data-masked", "true");
  if (info.project.name === "mobile") await end.tap();
  else await end.press("Enter");
  await expect(page.locator(".sb-now")).toContainText("Chorus 2");
  await expect(position(page)).toHaveAttribute("max", max!);
  expect(Number(await position(page).inputValue())).toBeGreaterThan(1);
  await button(page, "Show all").click();
  await expect(start).toHaveAttribute("data-loop", "start");
  await expect(end).toHaveAttribute("data-loop", "end");
});

test("independent mutes survive layout changes while the song keeps playing", async ({ page }) => {
  await page.goto("/songs/hallelujah");
  const guitar = button(page, "Chord audio");
  const piano = button(page, "Melody audio");
  await button(page, "Start playback").click();
  const elapsed = async () => Number(await position(page).inputValue());
  await expect.poll(elapsed).toBeGreaterThan(.3);
  const before = await elapsed();
  await piano.press("Space");
  await expect(piano).toHaveAttribute("aria-pressed", "false");
  await expect(guitar).toHaveAttribute("aria-pressed", "true");
  await guitar.click();
  for (const width of mobile() ? [1024, 390] : [390, 1024]) {
    await page.setViewportSize({ width, height: 768 });
    await expect(page.locator(".sb-page")).toHaveAttribute("data-mobile", String(width === 390));
    await expect(guitar).toHaveAttribute("aria-pressed", "false");
    await expect(piano).toHaveAttribute("aria-pressed", "false");
    await expect(button(page, "Pause playback")).toBeVisible();
  }
  await expect.poll(elapsed).toBeGreaterThan(before);
  await piano.click();
  await expect(piano).toHaveAttribute("aria-pressed", "true");
  await expect(guitar).toHaveAttribute("aria-pressed", "false");
  await button(page, "Pause playback").click();
});

test("song details share the view switch and the tools header prints the selected sheet", async ({ page }) => {
  if (!mobile()) await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/songs/hallelujah");
  await expect(position(page)).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  const controls = page.locator("article.sb-paper .sb-controls");
  const views = controls.getByRole("tablist");
  await expect(views.getByRole("tab")).toHaveCount(2);
  for (const name of ["Chords", "Sheet Music"]) {
    const view = views.getByRole("tab", { name, exact: true });
    await expect(view.locator("svg")).toBeVisible();
    await expect(view).toHaveText("");
  }
  await expect(controls.locator("dt")).toHaveText(["Key", "Capo", "Time", "Tempo"]);
  await expect(controls.locator("dl")).toBeVisible();
  await expect(controls.locator(".sb-print")).toHaveCount(0);
  const tabs = (await views.boundingBox())!;
  const details = (await controls.locator("dl").boundingBox())!;
  if (mobile()) {
    expect(tabs.y + tabs.height).toBeLessThanOrEqual(details.y);
  } else {
    expect(Math.abs(tabs.y + tabs.height / 2 - details.y - details.height / 2)).toBeLessThan(5);
    expect(tabs.x + tabs.width).toBeLessThanOrEqual(details.x);
    const keys = await checkPracticeKeys(page);
    const listen = (await tool(page, "Listen").boundingBox())!;
    expect(await keys.evaluateAll((items, bounds) => {
      const boxes = items.map(item => item.getBoundingClientRect());
      return boxes.every((box, i) => box.width > 0 && box.height > 0 && box.y === boxes[0].y && box.bottom <= bounds.y &&
        box.left >= (i ? boxes[i - 1].right : bounds.x) && box.right <= bounds.x + bounds.width);
    }, listen)).toBe(true);
  }
  const bar = (await controls.boundingBox())!;
  let right = details.x + details.width;
  for (const name of ["Chord audio", "Melody audio"]) {
    const part = controls.getByRole("button", { name, exact: true });
    await expect(part.locator("svg")).toBeVisible();
    await expect(part).toHaveText("");
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(right);
    expect(Math.abs(box.y + box.height / 2 - details.y - details.height / 2)).toBeLessThan(5);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    right = box.x + box.width;
  }
  expect(right).toBeLessThanOrEqual(Math.min(bar.x + bar.width, page.viewportSize()!.width));

  await page.evaluate(() => { window.print = () => {}; });
  for (const name of ["Chords", "Sheet Music"]) {
    const view = tab(page, name);
    await view.click();
    await expect(view).toHaveAttribute("aria-controls", "sb-panel");
    await expect(page.getByRole("tabpanel")).toHaveAccessibleName(name);
    await drawer(page, true);
    const head = page.locator(".sb-tool-head");
    await expect(head).toHaveText("Practice tools");
    if (mobile()) {
      await expect(button(page, "Expand practice tools")).toBeVisible();
      await expect(button(page, "Close practice tools")).toBeVisible();
    } else await expect(head.getByRole("button")).toHaveCount(1);
    const print = head.getByRole("button", { name: "Print " + name, exact: true });
    await expect(print.locator("svg")).toBeVisible();
    expect((await print.innerText()).trim()).toBe("");
    await print.click();
    await expect(page.locator(".sb-page")).toHaveAttribute("data-print", name);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await drawer(page, false);
  }
});

test("public lyrics open without editing or saving a personal copy", async ({ page }, info) => {
  const desktop = info.project.name === "desktop";
  await page.addInitScript(enabled => {
    Object.defineProperty(navigator, "pdfViewerEnabled", { value: enabled });
  }, desktop);
  await page.route("https://binary-lookup.churchofjesuschrist.org/**", route => route.abort());
  for (const slug of ["christmas-bells", "marys-lullaby", "when-joseph-went-to-bethlehem"]) {
    await page.goto("/songs/" + slug);
    await expect(button(page, "Start playback")).toBeEnabled();
    const text = "https://www.churchofjesuschrist.org/study/manual/childrens-songbook/" + slug + "?lang=eng";
    const reader = page.locator("#sb-lyric-score");
    await expect(reader.locator("object")).toHaveCount(0);
    if (!desktop) {
      await expect(page.getByRole("link", { name: "Full lyrics ↗" })).toHaveAttribute("href", text);
      continue;
    }
    await button(page, "Full lyrics").click();
    await expect(reader).toBeVisible();
    await expect(reader.locator("object")).toHaveAttribute("data", /\/mobile_optimized\.pdf#view=FitH$/);
    await expect(reader.getByText("Text only ↗")).toHaveAttribute("href", text);
    const pdf = await reader.getByText("Open PDF ↗").getAttribute("href");
    await expect(reader.locator("object")).toHaveAttribute("data", pdf + "#view=FitH");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    if (slug === "christmas-bells") await checkPrint(page, "Chords");
    await button(page, "Hide lyrics").click();
    await expect(reader).toBeHidden();
    await expect(reader.locator("object")).toHaveCount(0);
  }
  for (const [slug, path] of [["believe", "josh-groban/believe"], ["silver-bells", "perry-como/silver-bells"],
    ["c-h-r-i-s-t-m-a-s", "jim-reeves/c-h-r-i-s-t-m-a-s"]]) {
    await page.goto("/songs/" + slug);
    await expect(page.getByRole("link", { name: "Full lyrics ↗" })).toHaveAttribute("href",
      "https://www.karafun.com/karaoke/" + path + "/#:~:text=Lyrics");
  }
});

test("personal lyrics print, survive reload and can be removed without changing other songs", async ({ page }, info) => {
  await page.goto("/songs/christmas-bells");
  const lyrics = Array(14).fill("music").join(" ") + " gardenias on balconies";
  await button(page, "Add lyrics").click();
  const box = page.getByRole("textbox", { name: "Lyrics" });
  await box.fill("incomplete");
  await button(page, "Align chords").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("word counts");
  await box.fill(lyrics);
  await button(page, "Align chords").click();
  await expect(button(page, "Edit lyrics")).toBeVisible();
  const split = page.locator('.sb-line [data-word="gardenias"]');
  await expect(split).toHaveCount(2);
  await expect(split.first()).toHaveAttribute("data-seek", "48,108");
  if (info.project.name === "desktop") await checkPrint(page, "Chords");
  await tab(page, "Sheet Music").click();
  await expect(page.locator(".abcjs-lyric tspan").filter({ hasText: "gardenias" })).toBeVisible();
  await page.reload();
  await expect(split.first()).toBeVisible();
  await page.goto("/songs/silver-bells");
  await expect(button(page, "Add lyrics")).toBeVisible();
  await page.goto("/songs/christmas-bells");
  await button(page, "Edit lyrics").click();
  await expect(box).toHaveValue(lyrics);
  await button(page, "Remove lyrics").click();
  await page.reload();
  await expect(button(page, "Add lyrics")).toBeVisible();
  await expect(split).toHaveCount(0);
});
