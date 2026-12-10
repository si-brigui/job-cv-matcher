import { describe, it, expect } from "vitest";
import { findSkillsInLine, extractSkills, requiredYears } from "./extract";
import { jobRequirements, classifyLines } from "./requirements";
import { matchJob, verdict } from "./match";
import { keywordGaps } from "./keywords";
import { suggestions } from "./suggest";
import { validateRequest, buildMessages, parseAnswer, parseLetter, countPlaceholders, LIMITS } from "./prompt";
import { handle, rateLimited, providerConfig, monthlyLimit, memoryUsage, reserveMonthly } from "../../netlify/functions/llm.mjs";
import { SAMPLE_JOBS, SAMPLE_CV } from "../samples";
import { adLanguage, letterDate } from "./letter";

describe("skill extraction", () => {
  it("finds skills by name and alias in English and German", () => {
    expect(findSkillsInLine("Experience with PyTorch and Hugging Face")).toEqual(
      expect.arrayContaining(["pytorch", "transformers"])
    );
    expect(findSkillsInLine("Erfahrung mit maschinellem Lernen und Spracherkennung")).toEqual(
      expect.arrayContaining(["ml", "speech"])
    );
  });

  it("respects word boundaries", () => {
    expect(findSkillsInLine("We use JavaScript")).not.toContain("java");
    expect(findSkillsInLine("Strong C++ skills")).toContain("cpp");
    expect(findSkillsInLine("Strong C++ skills")).not.toContain("c");
    expect(findSkillsInLine("Send us your CV")).not.toContain("c");
    expect(findSkillsInLine("Frontend with React.js and Node.js")).toEqual(expect.arrayContaining(["react", "node"]));
  });

  it("only matches short single letter languages when written in capitals", () => {
    expect(findSkillsInLine("Statistics in R and Python")).toContain("r");
    expect(findSkillsInLine("a r b")).not.toContain("r");
    expect(findSkillsInLine("Backend in Go")).toContain("go");
    expect(findSkillsInLine("ready to go")).not.toContain("go");
  });

  it("keeps the line where a skill was found as evidence", () => {
    const skills = extractSkills("Projects\n- Built a REST API in Python\n- Docker setup");
    expect(skills.get("python")[0]).toBe("Built a REST API in Python");
    expect(skills.has("docker")).toBe(true);
  });

  it("reads required years of experience", () => {
    expect(requiredYears("You have 3+ years of professional experience").years).toBe(3);
    expect(requiredYears("Mindestens 2 Jahre Berufserfahrung").years).toBe(2);
    expect(requiredYears("No experience needed")).toBeNull();
  });
});

describe("requirements", () => {
  const ad = `Your tasks
- Build models in Python
Your profile
- Solid SQL skills
- Experience with PyTorch or TensorFlow
Nice to have
- Docker
We offer
- Free Java courses`;

  it("uses section headers to classify lines", () => {
    const kinds = Object.fromEntries(jobRequirements(ad).map((r) => [r.id, r.kind]));
    expect(kinds.python).toBe("task");
    expect(kinds.sql).toBe("must");
    expect(kinds.docker).toBe("nice");
  });

  it("ignores the benefits section", () => {
    expect(jobRequirements(ad).some((r) => r.ids.includes("java"))).toBe(false);
  });

  it("groups alternatives joined by or", () => {
    const group = jobRequirements(ad).find((r) => r.ids.includes("pytorch"));
    expect(group.ids).toEqual(["pytorch", "tensorflow"]);
  });

  it("detects nice-to-have cues inside a clause", () => {
    const kinds = Object.fromEntries(
      jobRequirements("Your profile\n- Very good English, German is a plus").map((r) => [r.id, r.kind])
    );
    expect(kinds.english).toBe("must");
    expect(kinds.german).toBe("nice");
  });

  it("understands German headers", () => {
    const lines = classifyLines("Deine Aufgaben\n- Entwicklung mit React\nDein Profil\n- Sehr gute Python Kenntnisse\nWünschenswert\n- Docker");
    expect(lines.map((l) => l.kind)).toEqual(["task", "must", "nice"]);
  });

  it("gives soft skills less weight", () => {
    const reqs = jobRequirements("Your profile\n- Python\n- Teamwork");
    const byId = Object.fromEntries(reqs.map((r) => [r.id, r.weight]));
    expect(byId.teamwork).toBeLessThan(byId.python);
  });
});

describe("matching", () => {
  it("scores 100 when every requirement is in the CV", () => {
    const r = matchJob("Your profile\n- Python\n- SQL", "Skills: Python, SQL");
    expect(r.score).toBe(100);
    expect(r.counts).toMatchObject({ match: 2, missing: 0 });
  });

  it("scores 0 when nothing matches", () => {
    expect(matchJob("Your profile\n- Python", "I like cooking").score).toBe(0);
  });

  it("gives partial credit for related skills", () => {
    const r = matchJob("Your profile\n- TypeScript", "Skills: JavaScript");
    expect(r.items[0].status).toBe("related");
    expect(r.items[0].via.id).toBe("javascript");
    expect(r.score).toBe(50);
  });

  it("weights must-haves higher than nice-to-haves", () => {
    const job = "Your profile\n- Python\nNice to have\n- Docker";
    expect(matchJob(job, "Python").score).toBeGreaterThan(matchJob(job, "Docker").score);
  });

  it("matches an alternative group with either skill", () => {
    const r = matchJob("Your profile\n- PyTorch or TensorFlow", "Deep learning with TensorFlow");
    expect(r.items[0].status).toBe("match");
    expect(r.items[0].matched.id).toBe("tensorflow");
  });

  it("lists CV skills the ad does not ask for", () => {
    const r = matchJob("Your profile\n- Python", "Python, Rust and Docker");
    expect(r.extras.map((s) => s.id)).toEqual(expect.arrayContaining(["rust", "docker"]));
  });

  it("works on the sample job ads", () => {
    for (const job of SAMPLE_JOBS) {
      const r = matchJob(job.text, SAMPLE_CV.text);
      expect(r.items.length).toBeGreaterThan(8);
      expect(r.score).toBeGreaterThan(40);
      expect(r.score).toBeLessThan(100);
    }
  });

  it("names the verdict", () => {
    expect(verdict(80).tone).toBe("good");
    expect(verdict(10).tone).toBe("bad");
  });
});

describe("keywords and suggestions", () => {
  it("finds repeated job words that the CV does not use", () => {
    const gaps = keywordGaps("stakeholder workshops with stakeholder groups and stakeholder reviews", "Python");
    expect(gaps[0]).toMatchObject({ term: "stakeholder", inCv: false });
  });

  it("puts missing must-haves first", () => {
    const r = matchJob("Your profile\n- Kubernetes\nNice to have\n- Docker", "Python");
    const s = suggestions(r);
    expect(s[0].priority).toBe("high");
    expect(s[0].text).toContain("Kubernetes");
  });
});

describe("LLM request", () => {
  const job = "Working student machine learning, Python and PyTorch required, team of six people.";
  const cv = "Student with Python projects, a weather dashboard and a recipe app in JavaScript.";

  it("validates inputs and limits", () => {
    expect(validateRequest({ job, cv })).toBeNull();
    expect(validateRequest({ job: "short", cv })).toMatch(/job/);
    expect(validateRequest({ job, cv: "x".repeat(LIMITS.cv + 1) })).toMatch(/too long/);
    expect(validateRequest(null)).toBeTruthy();
  });

  it("tells the model not to invent experience", () => {
    const [system, user] = buildMessages(job, cv);
    expect(system.content).toMatch(/Never invent/);
    expect(user.content).toContain(job);
    expect(user.content).toContain(cv);
  });

  it("builds a cover letter request that only uses CV facts", () => {
    expect(validateRequest({ job, cv, kind: "letter" })).toBeNull();
    expect(validateRequest({ job, cv, kind: "poem" })).toMatch(/Unknown/);
    const [system] = buildMessages(job, cv, [], "letter");
    expect(system.content).toMatch(/cover letter/);
    expect(system.content).toMatch(/Never invent/);
    expect(system.content).toMatch(/Never use these words or phrases/);
    const [de] = buildMessages(SAMPLE_JOBS.find((j) => j.id === "ki-werkstudent").text, cv, [], "letter");
    expect(de.content).toMatch(/Sehr geehrte Damen und Herren/);
    expect(system.content).toMatch(/Dear Hiring Team/);
    expect(system.content).not.toMatch(/Sehr geehrte/);
  });

  it("parses the letter and keeps only contact data found in the sources", () => {
    const cvText = "Jana Beispiel, jana@example.com, Python projects and a weather dashboard";
    const jobText = "Werkstudent KI bei Brückenwerk Software AG, Braunschweig. Python required.";
    const raw = JSON.stringify({
      sender: { name: "Jana Beispiel", email: "jana@example.com", phone: "+49 170 000" },
      recipient: { contact: "Frau Müller", company: "Brückenwerk Software AG" },
      subject: "Bewerbung als Werkstudentin KI",
      greeting: "Sehr geehrte Damen und Herren,",
      paragraphs: ["Eins.", "Zwei.", "Ab [start date]."],
      closing: "Mit freundlichen Grüßen",
    });
    const l = parseLetter(raw, cvText, jobText);
    expect(l.sender).toMatchObject({ name: "Jana Beispiel", email: "jana@example.com", phone: "" });
    expect(l.recipient).toMatchObject({ contact: "", company: "Brückenwerk Software AG" });
    expect(l.paragraphs).toHaveLength(3);
    expect(countPlaceholders(l.paragraphs.join("\n"))).toBe(1);
    expect(parseLetter("Dear team,\n\nPlain text.", cvText, jobText).paragraphs).toHaveLength(2);
  });

  it("passes the missing skills to the model", () => {
    const [, user] = buildMessages(job, cv, ["PyTorch", "Docker"]);
    expect(user.content).toContain("Missing skills: PyTorch, Docker");
  });

  it("keeps only bullets whose source is in the CV", () => {
    const raw = `Here you go: {"bullets":[
      {"text":"Built a weather dashboard","source":"a weather dashboard"},
      {"text":"Led a team of ten","source":"Managed ten engineers"}],
      "gap":{"skill":"PyTorch","action":"Train one small model."}}`;
    const out = parseAnswer(raw, cv);
    expect(out.bullets).toEqual([{ text: "Built a weather dashboard", source: "a weather dashboard" }]);
    expect(out.gap.skill).toBe("PyTorch");
    expect(parseAnswer("no json here", cv)).toBeNull();
  });

  it("reports whether a key is configured", async () => {
    const off = await handle(new Request("http://x/", { method: "GET" }), { env: {} });
    expect(await off.json()).toEqual({ enabled: false });
    const on = await handle(new Request("http://x/", { method: "GET" }), { env: { GROQ_API_KEY: "k" } });
    expect(await on.json()).toEqual({ enabled: true });
  });

  it("calls the API with a capped answer length", async () => {
    let sent;
    const fetchImpl = async (url, init) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ model: "m", choices: [{ message: { content: "- Built X" } }] }));
    };
    const req = new Request("http://x/", { method: "POST", body: JSON.stringify({ job, cv }) });
    const res = await handle(req, { env: { GROQ_API_KEY: "k" }, fetchImpl, ip: "test-1" });
    expect(await res.json()).toEqual({ answer: "- Built X", model: "m" });
    expect(sent.max_tokens).toBeLessThanOrEqual(600);
  });

  it("asks once more when the letter uses banned phrases", async () => {
    const letterJson = (text) =>
      JSON.stringify({ greeting: "Dear Hiring Team", paragraphs: [text, "Two.", "Three."], closing: "Kind regards" });
    const answers = [letterJson("I am excited to apply."), letterJson("I am applying for this role.")];
    let calls = 0;
    const fetchImpl = async () => {
      const content = answers[calls++];
      return new Response(JSON.stringify({ model: "m", choices: [{ message: { content } }] }));
    };
    const req = new Request("http://x/", { method: "POST", body: JSON.stringify({ job, cv, kind: "letter" }) });
    const res = await handle(req, { env: { GROQ_API_KEY: "k" }, fetchImpl, usage: memoryUsage(), ip: "test-letter" });
    const out = await res.json();
    expect(calls).toBe(2);
    expect(out.letter.paragraphs[0]).toBe("I am applying for this role.");
    expect(out.letter.greeting).toBe("Dear Hiring Team,");
  });

  it("rejects bad requests without calling the API", async () => {
    const fetchImpl = () => {
      throw new Error("should not be called");
    };
    const req = new Request("http://x/", { method: "POST", body: JSON.stringify({ job: "", cv }) });
    const res = await handle(req, { env: { GROQ_API_KEY: "k" }, fetchImpl, ip: "test-2" });
    expect(res.status).toBe(400);
  });

  it("rate limits per IP", () => {
    const now = 1_000_000;
    for (let i = 0; i < 20; i++) expect(rateLimited("ip-rl", now + i)).toBe(false);
    expect(rateLimited("ip-rl", now + 21)).toBe(true);
    expect(rateLimited("ip-rl", now + 60 * 60 * 1000 + 30)).toBe(false);
  });
});

const validPost = () =>
  new Request("https://x/", {
    method: "POST",
    body: JSON.stringify({
      job: "Working student machine learning, Python and PyTorch required, team of six people.",
      cv: "Student with Python projects, a weather dashboard and a recipe app in JavaScript.",
    }),
  });

describe("LLM budget and provider", () => {
  const okFetch = async () => new Response(JSON.stringify({ model: "m", choices: [{ message: { content: "ok [1]" } }] }));

  it("prefers the generic LLM settings and defaults to OpenRouter", () => {
    expect(providerConfig({ LLM_API_KEY: "a" })).toEqual({
      key: "a",
      url: "https://openrouter.ai/api/v1",
      model: "meta-llama/llama-3.3-70b-instruct",
    });
    expect(providerConfig({ LLM_API_KEY: "a", LLM_BASE_URL: "https://api.example.com/v1/", LLM_MODEL: "x" }).url).toBe(
      "https://api.example.com/v1"
    );
    expect(providerConfig({ GROQ_API_KEY: "g" }).url).toContain("groq");
    expect(providerConfig({})).toBeNull();
  });

  it("reads the monthly limit with a safe default", () => {
    expect(monthlyLimit({})).toBe(3000);
    expect(monthlyLimit({ LLM_MONTHLY_LIMIT: "50" })).toBe(50);
    expect(monthlyLimit({ LLM_MONTHLY_LIMIT: "abc" })).toBe(3000);
  });

  it("counts requests per calendar month", async () => {
    const usage = memoryUsage();
    const nov = new Date("2026-11-30T23:00:00Z");
    const dec = new Date("2026-12-01T01:00:00Z");
    expect(await reserveMonthly(usage, 2, nov)).toBe(true);
    expect(await reserveMonthly(usage, 2, nov)).toBe(true);
    expect(await reserveMonthly(usage, 2, nov)).toBe(false);
    expect(await reserveMonthly(usage, 2, dec)).toBe(true);
  });

  it("stops calling the LLM once the monthly budget is used", async () => {
    const usage = memoryUsage();
    let calls = 0;
    const fetchImpl = async (...args) => {
      calls += 1;
      return okFetch(...args);
    };
    const env = { LLM_API_KEY: "k", LLM_MONTHLY_LIMIT: "2" };
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      const res = await handle(validPost(), { env, fetchImpl, usage, ip: `budget-${i}` });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 429]);
    expect(calls).toBe(2);
  });

  it("sends the request to the configured provider and model", async () => {
    let url;
    let sent;
    const fetchImpl = async (u, init) => {
      url = u;
      sent = JSON.parse(init.body);
      return okFetch();
    };
    const env = { LLM_API_KEY: "k", LLM_MODEL: "some/model" };
    await handle(validPost(), { env, fetchImpl, usage: memoryUsage(), ip: "provider" });
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(sent.model).toBe("some/model");
    expect(sent.max_tokens).toBe(600);
  });

  it("reports used-up credits without exposing provider errors", async () => {
    const fetchImpl = async () => new Response("{}", { status: 402 });
    const res = await handle(validPost(), { env: { LLM_API_KEY: "k" }, fetchImpl, usage: memoryUsage(), ip: "credits" });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/budget/);
  });
});

describe("languages", () => {
  it("writes suggestions in German", () => {
    const r = matchJob("Your profile\n- Kubernetes", "Python");
    expect(suggestions(r, 6, "de")[0].text).toMatch(/wird vorausgesetzt/);
  });
});

describe("letter language", () => {
  it("detects the language of the job ad", () => {
    expect(adLanguage(SAMPLE_JOBS.find((j) => j.id === "ki-werkstudent").text)).toBe("de");
    expect(adLanguage(SAMPLE_JOBS.find((j) => j.id === "ml-student").text)).toBe("en");
  });

  it("formats the date for that language", () => {
    const day = new Date("2026-12-09T12:00:00Z");
    expect(letterDate("de", day)).toBe("9. Dezember 2026");
    expect(letterDate("en", day)).toBe("9 December 2026");
  });
});
