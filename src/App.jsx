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

function ScoreRing({ score, tone }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className={`ring ring--${tone}`} viewBox="0 0 120 120" role="img" aria-label={`Match score ${score} percent`}>
      <circle cx="60" cy="60" r={r} className="ring__track" />
      <circle
        cx="60"
        cy="60"
        r={r}
        className="ring__value"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        transform="rotate(-90 60 60)"
      />
      <text x="60" y="66" textAnchor="middle" className="ring__text">
        {score}%
      </text>
    </svg>
  );
}

function RequirementRow({ item }) {
  return (
    <li className={`req req--${item.status}`}>
      <div className="req__head">
        <span className="req__name">{item.name}</span>
        <span className={`badge badge--${item.status}`}>
          {item.status === "related" ? `Related: ${item.via.name}` : STATUS_LABEL[item.status]}
        </span>
      </div>
      <p className="req__line">
        <span className="req__label">Ad</span>
        {item.line}
      </p>
      {item.evidence && (
        <p className="req__line req__line--cv">
          <span className="req__label">CV</span>
          {item.evidence}
        </p>
      )}
    </li>
  );
}

export default function App() {
  const [jobId, setJobId] = useState(SAMPLE_JOBS[0].id);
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
    setJobId(id);
    const sample = SAMPLE_JOBS.find((j) => j.id === id);
    if (sample) setJob(sample.text);
    if (id === "own") setJob("");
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
      setRewrite({ ok: true, ...(await rewriteWithLlm(job.slice(0, LIMITS.job), cv.slice(0, LIMITS.cv))) });
    } catch (e) {
      setRewrite({ ok: false, error: e.message });
    } finally {
      setRewriting(false);
    }
  };

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Job ↔ CV Matcher</h1>
          <p>
            Paste a job ad and your CV. The matcher finds the skills the ad asks for, checks which ones your CV shows,
            and explains every result with the line it came from. Everything runs in your browser.
          </p>
        </div>
        <a className="top__link" href="https://github.com/si-brigui/job-cv-matcher" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </header>

      <section className="inputs">
        <div className="panel">
          <div className="panel__head">
            <label htmlFor="job">Job ad</label>
            <select value={jobId} onChange={(e) => pickJob(e.target.value)} aria-label="Choose a sample job ad">
              {SAMPLE_JOBS.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
              <option value="own">My own job ad</option>
            </select>
          </div>
          <textarea
            id="job"
            value={job}
            onChange={(e) => {
              setJob(e.target.value);
              setJobId("own");
            }}
            placeholder="Paste the full job ad here, including the requirements section."
            spellCheck="false"
          />
        </div>

        <div className="panel">
          <div className="panel__head">
            <label htmlFor="cv">
              CV <span className="muted">· {cvName}</span>
            </label>
            <div className="panel__actions">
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
      </section>

      {empty ? (
        <section className="panel empty">
          <p>No skills found in the job ad yet. Paste an ad with a requirements or profile section.</p>
        </section>
      ) : (
        <section className="results">
          <aside className="summary panel">
            <ScoreRing score={result.score} tone={v.tone} />
            <h2>{v.label}</h2>
            <ul className="counts">
              <li>
                <strong>{result.counts.match}</strong> in your CV
              </li>
              <li>
                <strong>{result.counts.related}</strong> related
              </li>
              <li>
                <strong>{result.counts.missing}</strong> missing
              </li>
            </ul>
            <p className="muted small">
              {result.counts.mustCovered} of {result.counts.must} must-haves covered. Must-haves count 3×, daily tasks
              2×, nice-to-haves 1×. Related skills give half credit.
            </p>
            {result.years && (
              <p className="small years">
                The ad asks for <strong>{result.years.years}+ years</strong> of experience.
              </p>
            )}
          </aside>

          <div className="details">
            <div className="panel">
              <h3>Requirements</h3>
              {groups.map((g) => (
                <div key={g.kind} className="group">
                  <h4>
                    {KIND_LABEL[g.kind]} <span className="muted">({g.items.length})</span>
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
              <div className="panel">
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
                <div className="panel">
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
                <div className="panel">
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

              <div className="panel">
                <h3>Rewrite with an LLM</h3>
                {llmOn ? (
                  <>
                    <p className="muted small">
                      Sends the ad and the CV to the model and asks for three tailored bullet points. The model is told
                      to use only facts from your CV.
                    </p>
                    <button type="button" className="primary" onClick={runRewrite} disabled={rewriting}>
                      {rewriting ? "Writing…" : "Suggest bullet points"}
                    </button>
                    {rewrite && !rewrite.ok && <p className="error">{rewrite.error}</p>}
                    {rewrite?.ok && (
                      <div className="rewrite">
                        <pre>{rewrite.answer}</pre>
                        <p className="muted small">Written by {rewrite.model}. Check every line before you use it.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="muted small">
                    {llmOn === null
                      ? "Checking…"
                      : "Not configured on this deployment. The matching above does not need it."}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      <footer className="foot muted small">
        Sample job ads and the sample CV are fictional. Your CV is only sent anywhere if you press the LLM button.
      </footer>
    </div>
  );
}
