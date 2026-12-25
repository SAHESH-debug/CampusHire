// Standalone Windows integration test. Uses an isolated DB and a headless Edge session.
const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict");

async function test() {
  const root = path.resolve(__dirname, "..");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "campushire-test-"));
  const real = process.env.TEST_LOCAL_AI === "1",
    port = 5089,
    base = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    CAMPUSHIRE_HOME: home,
    CAMPUSHIRE_AI: real ? "1" : "0",
    CAMPUSHIRE_DEMO: "1",
  };
  delete env.CAMPUSHIRE_DATABASE;
  const proc = spawn("python", ["-B", "run.py", "--port", String(port)], {
    cwd: root,
    windowsHide: true,
    stdio: "inherit",
    env,
  });
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", async (d) => {
      console.log("Confirming test action", d.message());
      await d.accept();
    });
    for (let i = 0; i < 40; i++) {
      if (proc.exitCode !== null) throw Error("The temporary server stopped");
      if (
        await fetch(base)
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      await new Promise((r) => setTimeout(r, 250));
    }
    const click = (name) => p.getByRole("button", { name }).first().click();
    const close = () => click(/^Close$/);
    const wait = async (text) => p.getByText(text, { exact: true }).first().waitFor();
    const switchToStudent = async () => {
      await click(/Demo/);
      await p.getByRole("combobox", { name: "Student" }).selectOption("demo-applicant");
      await click("Open student view");
      await p.locator(".accountBar small").getByText("student").waitFor();
    };
    const fits = async () =>
      assert(
        await p.locator("body").evaluate((el) => el.scrollWidth <= window.innerWidth),
        "horizontal overflow",
      );
    await p.goto(base);
    await p.locator(".appRow").first().waitFor();
    await fits();
    await click("Post a role");
    await p.getByLabel("Job title").fill("Platform Intern");
    await p.getByLabel("Location & work mode").fill("Chennai");
    await p
      .getByLabel("Job description")
      .fill(fs.readFileSync(path.join(root, "samples", "Backend-role.txt"), "utf8"));
    await click("Suggest skills");
    await p.waitForFunction(() =>
      document.querySelector('dialog input[placeholder^="Figma"]').value.includes("SQL"),
    );
    await click("Publish role");
    await wait("Platform Intern");
    await switchToStudent();
    await click("My résumé");
    if (real) await p.getByText(/Use local AI/).waitFor();
    const response = p.waitForResponse((r) => r.url().endsWith("/api/parse"), { timeout: 270000 });
    await p
      .locator("input[type=file]")
      .setInputFiles(path.join(root, "samples", "Resume-Jaya.pdf"));
    const parsed = await (await response).json();
    console.log("Extracted", parsed.engine, parsed.name, parsed.skills, parsed.cgpa);
    if (real) assert.match(parsed.engine, /gemma|llama|qwen/);
    await wait("Save profile");
    assert.equal(parsed.name, "Jaya Krishnan");
    assert.equal(parsed.cgpa, "8.65");
    await click("Save profile");
    await p
      .locator(".job")
      .filter({ hasText: "Platform Intern" })
      .getByRole("button", { name: "Apply now" })
      .click();
    await p.locator(".appRow").filter({ hasText: "Platform Intern" }).waitFor();
    await click(/Demo/);
    await click(/Recruiter/);
    await wait("Hiring overview");
    await p.locator(".appRow").filter({ hasText: "Platform Intern" }).click();
    await wait("Required skills found");
    const brief = p.waitForResponse((r) => r.url().endsWith("/brief"), { timeout: 270000 });
    await click("Prepare interview brief");
    const result = await (await brief).json();
    console.log("Interview brief", JSON.stringify(result));
    if (real) assert(result.model && result.answer && result.sources.length);
    assert(result.questions.length > 0);
    await p.getByLabel("Question").fill("What evidence of SQL is there?");
    const question = p.waitForResponse((r) => r.url().endsWith("/ask"), { timeout: 270000 });
    await click(/^Ask$/);
    const q = await (await question).json();
    assert(q.sources.some((s) => s.text.includes("SQL")));
    if (real) assert(q.model && q.answer);
    console.log("Résumé answer", q.answer || "text-only");
    await click(/Approve interview/);
    await wait(
      "Waiting for candidate confirmation · Coordinate meeting details with applicant@campushire.test.",
    );
    await close();
    await switchToStudent();
    await click(/Interviews$/);
    await p.locator(".booked .appointment").first().click();
    await click("Confirm time");
    await wait("Confirmed by candidate · Coordinate meeting details with maya@campushire.test.");
    const ics = await p.locator("dialog a").getAttribute("href");
    assert((await (await p.request.get(base + ics)).text()).includes("BEGIN:VEVENT"));
    await close();
    await click(/Demo/);
    await click("Placement admin");
    await click("Directory");
    await wait("Accounts");
    for (const width of [320, 390, 768, 1050, 1100, 1240, 1440]) {
      await p.setViewportSize({ width, height: 860 });
      await fits();
      if (width <= 800) await click("Menu");
      await click(/^Overview$/);
      await fits();
    }
    assert.deepEqual(errors, []);
    console.log("Browser workflow passed.");
  } finally {
    if (browser) await browser.close();
    proc.kill();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
