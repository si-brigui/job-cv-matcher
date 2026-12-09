import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { matchJob, verdict } from "./match/match";
import { suggestions } from "./match/suggest";
import { llmAvailable, rewriteWithLlm } from "./match/llm";
import { LIMITS } from "./match/prompt";
import { SAMPLE_JOBS, SAMPLE_CV } from "./samples";
import "./App.css";

const KIND_LABEL = { must: "Must have", task: "Daily work", other: "Mentioned", nice: "Nice to have" };
const STATUS_LABEL = { match: "In your CV", related: "Related", missing: "Missing" };
const MAX_FILE_MB = 10;

async function readCvFile(file) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`${file.name} is larger than ${MAX_FILE_MB} MB.`);
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) {
    const { readPdf } = await import("./match/pdf");
    const pages = await readPdf(file);
    const text = pages.map((p) => p.text).join("\n");
    if (text.trim().length < 50) throw new Error(`${file.name} has no selectable text. It is probably a scanned PDF.`);
    return text;
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return file.text();
  throw new Error("Only PDF, TXT and MD files are supported.");
}

function Medallion({ score, tone }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className={`medal medal--${tone}`} role="img" aria-label={`Match score ${score} percent`}>
      <svg viewBox="0 0 180 180" aria-hidden="true">
        <circle cx="90" cy="90" r="86" className="medal__halo" />
        <circle cx="90" cy="90" r={r} className="medal__track" />
        <circle
          cx="90"
          cy="90"
          r={r}
          className="medal__value"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          transform="rotate(-90 90 90)"
        />
      </svg>
      <div className="medal__face">
        <span className="medal__score">{score}</span>
        <span className="medal__unit">% match</span>
      </div>
    </div>
  );
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      setDone(false);
    }
  };
  return (
    <button type="button" className="copy" onClick={copy}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function Rewrite({ data }) {
  if (!data.bullets) {
    return (
      <div className="rewrite">
        <pre>{data.answer}</pre>
      </div>
    );
  }
  return (
    <div className="rewrite">
      {data.bullets.length > 0 && (
        <ul className="bullets">
          {data.bullets.map((b, i) => (
            <li key={i} className="bullet">
              <div className="bullet__row">
                <p className="bullet__text">{b.text}</p>
                <CopyButton text={b.text} />
              </div>
              <p className="bullet__src">From your CV: “{b.source}”</p>
            </li>
          ))}
        </ul>
      )}
      {data.gap && (
        <div className="gap">
          <p className="gap__title">Biggest gap: {data.gap.skill}</p>
          <p className="gap__action">{data.gap.action}</p>
        </div>
      )}
    </div>
  );
}

const MARK = { match: "✓", related: "≈", missing: "✕" };

function RequirementRow({ item }) {
  return (
    <li className={`req req--${item.status}`}>
      <span className="req__mark" aria-hidden="true">
        {MARK[item.status]}
      </span>
      <div className="req__body">
        <div className="req__head">
          <span className="req__name">{item.name}</span>
          <span className="req__status">
            {item.status === "related" ? `Related: ${item.via.name}` : STATUS_LABEL[item.status]}
          </span>
        </div>
        <p className="req__line">
          <span className="req__src">Ad</span>
          {item.line}
        </p>
        {item.evidence && (
          <p className="req__line req__line--cv">
            <span className="req__src">CV</span>
            {item.evidence}
          </p>
        )}
      </div>
    </li>
  );
}

export default function App() {
  const [jobId, setJobId] = useState(SAMPLE_JOBS[0].id);
  const [lastSample, setLastSample] = useState(SAMPLE_JOBS[0].id);
  const [job, setJob] = useState(SAMPLE_JOBS[0].text);
  const [cv, setCv] = useState(SAMPLE_CV.text);
  const [cvName, setCvName] = useState(SAMPLE_CV.title);
  const [fileError, setFileError] = useState("");
  const [reading, setReading] = useState(false);
  const [llmOn, setLlmOn] = useState(null);
  const [rewrite, setRewrite] = useState(null);
  const [rewriting, setRewriting] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    llmAvailable().then(setLlmOn);
  }, []);

  const deferredJob = useDeferredValue(job);
  const deferredCv = useDeferredValue(cv);
  const result = useMemo(() => matchJob(deferredJob, deferredCv), [deferredJob, deferredCv]);
  const tips = useMemo(() => suggestions(result), [result]);
  const v = verdict(result.score);
  const empty = result.items.length === 0;

  const groups = ["must", "task", "other", "nice"]
    .map((kind) => ({ kind, items: result.items.filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length > 0);

  const pickJob = (id) => {
    if (id === jobId) return;
    setJobId(id);
    const sample = SAMPLE_JOBS.find((j) => j.id === id);
    if (sample) {
      setJob(sample.text);
      setLastSample(id);
    }
    if (id === "own") {
      setJob("");
      requestAnimationFrame(() => document.getElementById("job")?.focus());
    }
    setRewrite(null);
  };

  const onFile = async (file) => {
    if (!file) return;
    setReading(true);
    setFileError("");
    try {
      setCv(await readCvFile(file));
      setCvName(file.name);
      setRewrite(null);
    } catch (e) {
      setFileError(e.message);
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const runRewrite = async () => {
    setRewriting(true);
    try {
      const missing = result.items.filter((i) => i.status === "missing").map((i) => i.name);
      setRewrite({ ok: true, ...(await rewriteWithLlm(job.slice(0, LIMITS.job), cv.slice(0, LIMITS.cv), missing)) });
    } catch (e) {
      setRewrite({ ok: false, error: e.message });
    } finally {
      setRewriting(false);
    }
  };

  return (
    <div className="app">
      <header className="hero">
        <div className="wrap hero__inner">
          <div className="hero__text">
            <h1>Job ↔ CV Matcher</h1>
            <p>
              Paste a job ad and your CV. The matcher finds the skills the ad asks for, checks which ones your CV
              shows, and explains every result with the line it came from. Everything runs in your browser.
            </p>
          </div>
          <a className="hero__link" href="https://github.com/si-brigui/job-cv-matcher" target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </div>
      </header>

      <section className="desk">
        <div className="wrap sheets">
          <div className="sheet">
            <span className="clip" aria-hidden="true" />
            <div className="sheet__head">
              <label htmlFor="job">Job ad</label>
              <div className="switch" role="radiogroup" aria-label="Job ad source">
                <button
                  type="button"
                  role="radio"
                  aria-checked={jobId === "own"}
                  className={jobId === "own" ? "is-on" : ""}
                  onClick={() => pickJob("own")}
                >
                  My own ad
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={jobId !== "own"}
                  className={jobId !== "own" ? "is-on" : ""}
                  onClick={() => pickJob(lastSample)}
                >
                  Try an example
                </button>
              </div>
            </div>
            {jobId !== "own" && (
              <div className="examples">
                {SAMPLE_JOBS.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    className={`example ${jobId === j.id ? "is-on" : ""}`}
                    aria-pressed={jobId === j.id}
                    onClick={() => pickJob(j.id)}
                  >
                    {j.title}
                  </button>
                ))}
              </div>
            )}
            <textarea
              id="job"
              value={job}
              onChange={(e) => {
                setJob(e.target.value);
                setJobId("own");
              }}
              placeholder="Paste the full job ad here, including the tasks and the requirements."
              spellCheck="false"
            />
          </div>

          <div className="sheet">
            <span className="clip" aria-hidden="true" />
            <div className="sheet__head">
              <label htmlFor="cv">
                CV <span className="muted">{cvName}</span>
              </label>
              <div className="sheet__actions">
                <button type="button" className="ghost" onClick={() => fileInput.current?.click()} disabled={reading}>
                  {reading ? "Reading…" : "Upload PDF"}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setCv(SAMPLE_CV.text);
                    setCvName(SAMPLE_CV.title);
                    setFileError("");
                  }}
                >
                  Sample CV
                </button>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.txt,.md"
                className="sr-only"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </div>
            <textarea
              id="cv"
              value={cv}
              onChange={(e) => {
                setCv(e.target.value);
                setCvName("edited");
              }}
              placeholder="Paste your CV as text or upload a PDF."
              spellCheck="false"
            />
            {fileError && <p className="error">{fileError}</p>}
          </div>
        </div>
      </section>

      {empty ? (
        <section className="band">
          <p className="wrap empty">Paste a job ad above to see how well your CV fits it.</p>
        </section>
      ) : (
        <>
          <section className="band">
            <div className="wrap verdict">
              <Medallion score={result.score} tone={v.tone} />
              <div className="verdict__text">
                <h2>{v.label}</h2>
                <p>
                  {result.counts.mustCovered} of {result.counts.must} must-haves covered.
                  {result.years && ` The ad asks for ${result.years.years}+ years of experience.`}
                </p>
                <p className="verdict__note">
                  Must-haves count three times, daily tasks twice, nice-to-haves once. Related skills give half credit.
                </p>
              </div>
              <ul className="tiles">
                <li className="tile tile--match">
                  <strong>{result.counts.match}</strong>
                  <span>in your CV</span>
                </li>
                <li className="tile tile--related">
                  <strong>{result.counts.related}</strong>
                  <span>related</span>
                </li>
                <li className="tile tile--missing">
                  <strong>{result.counts.missing}</strong>
                  <span>missing</span>
                </li>
              </ul>
            </div>
          </section>

          <section className="report">
            <div className="wrap report__grid">
              <div className="reqs-col">
                <h3>Requirements</h3>
                {groups.map((g) => (
                  <div key={g.kind} className="group">
                    <h4>
                      {KIND_LABEL[g.kind]} <span className="muted">{g.items.length}</span>
                    </h4>
                    <ul className="reqs">
                      {g.items.map((item) => (
                        <RequirementRow key={item.id} item={item} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="side">
                <div className="note">
                  <h3>What to improve</h3>
                  {tips.length === 0 ? (
                    <p className="muted">Nothing important is missing.</p>
                  ) : (
                    <ol className="tips">
                      {tips.map((t, i) => (
                        <li key={i} className={`tip tip--${t.priority}`}>
                          {t.text}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {result.keywords.length > 0 && (
                  <div className="note">
                    <h3>Words the ad repeats</h3>
                    <div className="chips">
                      {result.keywords.map((k) => (
                        <span key={k.term} className={`chip ${k.inCv ? "chip--ok" : "chip--miss"}`}>
                          {k.term} <small>×{k.count}</small>
                        </span>
                      ))}
                    </div>
                    <p className="muted small">Green words already appear in your CV.</p>
                  </div>
                )}

                {result.extras.length > 0 && (
                  <div className="note">
                    <h3>Your other skills</h3>
                    <div className="chips">
                      {result.extras.map((s) => (
                        <span key={s.id} className="chip">
                          {s.name}
                        </span>
                      ))}
                    </div>
                    <p className="muted small">Not asked for in this ad, but worth keeping if there is space.</p>
                  </div>
                )}

                <div className="note note--dark">
                  <h3>Rewrite with an LLM</h3>
                  {llmOn ? (
                    <>
                      <p className="small">
                        Sends the ad and the CV to the model and asks for three bullet points tailored to this ad. Each one
                        shows the line of your CV it comes from.
                      </p>
                      <button type="button" className="primary" onClick={runRewrite} disabled={rewriting}>
                        {rewriting ? "Writing…" : "Suggest bullet points"}
                      </button>
                      {rewrite && !rewrite.ok && <p className="error">{rewrite.error}</p>}
                      {rewrite?.ok && (
                        <>
                          <Rewrite data={rewrite} />
                          <p className="small">Written by {rewrite.model}. Check every line before you use it.</p>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="small">
                      {llmOn === null
                        ? "Checking…"
                        : "Not configured on this deployment. The matching above does not need it."}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="foot">
        <p className="wrap">
          Sample job ads and the sample CV are fictional. Your CV is only sent anywhere if you press the LLM button.
        </p>
      </footer>
    </div>
  );
}
