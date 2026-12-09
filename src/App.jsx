import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { matchJob, verdict } from "./match/match";
import { suggestions } from "./match/suggest";
import { llmAvailable, rewriteWithLlm, writeLetter } from "./match/llm";
import { LIMITS, countPlaceholders } from "./match/prompt";
import { downloadPdf, downloadTxt } from "./match/letter";
import { SAMPLE_JOBS, SAMPLE_CV } from "./samples";
import { STRINGS, initialLang, saveLang } from "./i18n";
import "./App.css";

const MAX_FILE_MB = 10;
const LETTER_MIN_SCORE = 50;

const FILE_ERRORS = {
  en: {
    tooLarge: (n) => `${n} is larger than ${MAX_FILE_MB} MB.`,
    scanned: (n) => `${n} has no selectable text. It is probably a scanned PDF.`,
    type: "Only PDF, TXT and MD files are supported.",
  },
  de: {
    tooLarge: (n) => `${n} ist größer als ${MAX_FILE_MB} MB.`,
    scanned: (n) => `${n} enthält keinen markierbaren Text. Vermutlich ist es ein gescanntes PDF.`,
    type: "Nur PDF-, TXT- und MD-Dateien werden unterstützt.",
  },
};

async function readCvFile(file, lang) {
  const e = FILE_ERRORS[lang];
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(e.tooLarge(file.name));
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) {
    const { readPdf } = await import("./match/pdf");
    const pages = await readPdf(file);
    const text = pages.map((p) => p.text).join("\n");
    if (text.trim().length < 50) throw new Error(e.scanned(file.name));
    return text;
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return file.text();
  throw new Error(e.type);
}

function Medallion({ score, tone, t }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className={`medal medal--${tone}`} role="img" aria-label={t.scoreLabel(score)}>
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
        <span className="medal__unit">{t.matchUnit}</span>
      </div>
    </div>
  );
}

function CopyButton({ text, t }) {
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
      {done ? t.copied : t.copy}
    </button>
  );
}

function Rewrite({ data, t }) {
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
                <CopyButton text={b.text} t={t} />
              </div>
              <p className="bullet__src">
                {t.fromCv}: “{b.source}”
              </p>
            </li>
          ))}
        </ul>
      )}
      {data.gap && (
        <div className="gap">
          <p className="gap__title">
            {t.gap}: {data.gap.skill}
          </p>
          <p className="gap__action">{data.gap.action}</p>
        </div>
      )}
    </div>
  );
}

function Letter({ data, onChange, t }) {
  const left = countPlaceholders(data.letter);
  return (
    <div className="letter">
      <textarea
        className="letter__text"
        value={data.letter}
        onChange={(e) => onChange(e.target.value)}
        aria-label={t.letterTitle}
        spellCheck="true"
      />
      {left > 0 && <p className="letter__left">{t.placeholdersLeft(left)}</p>}
      <div className="letter__actions">
        <CopyButton text={data.letter} t={t} />
        <button type="button" className="copy" onClick={() => downloadTxt(data.letter)}>
          {t.downloadTxt}
        </button>
        <button type="button" className="copy" onClick={() => downloadPdf(data.letter)}>
          {t.downloadPdf}
        </button>
      </div>
    </div>
  );
}

const MARK = { match: "✓", related: "≈", missing: "✕" };

function RequirementRow({ item, t }) {
  return (
    <li className={`req req--${item.status}`}>
      <span className="req__mark" aria-hidden="true">
        {MARK[item.status]}
      </span>
      <div className="req__body">
        <div className="req__head">
          <span className="req__name">{item.name}</span>
          <span className="req__status">
            {item.status === "related" ? t.relatedTo(item.via.name) : t.status[item.status]}
          </span>
        </div>
        <p className="req__line">
          <span className="req__src">{t.ad}</span>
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
  const [lang, setLang] = useState(initialLang);
  const t = STRINGS[lang];
  const [jobId, setJobId] = useState(SAMPLE_JOBS[0].id);
  const [lastSample, setLastSample] = useState(SAMPLE_JOBS[0].id);
  const [job, setJob] = useState(SAMPLE_JOBS[0].text);
  const [cv, setCv] = useState(SAMPLE_CV.text);
  const [cvName, setCvName] = useState("sample");
  const [fileError, setFileError] = useState("");
  const [reading, setReading] = useState(false);
  const [llmOn, setLlmOn] = useState(null);
  const [rewrite, setRewrite] = useState(null);
  const [rewriting, setRewriting] = useState(false);
  const [letter, setLetter] = useState(null);
  const [lettering, setLettering] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    llmAvailable().then(setLlmOn);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    saveLang(lang);
  }, [lang]);

  const deferredJob = useDeferredValue(job);
  const deferredCv = useDeferredValue(cv);
  const result = useMemo(() => matchJob(deferredJob, deferredCv), [deferredJob, deferredCv]);
  const tips = useMemo(() => suggestions(result, 6, lang), [result, lang]);
  const v = verdict(result.score);
  const empty = result.items.length === 0;
  const missing = result.items.filter((i) => i.status === "missing").map((i) => i.name);
  const cvLabel = cvName === "sample" ? t.sampleCvName : cvName === "edited" ? t.edited : cvName;

  const groups = ["must", "task", "other", "nice"]
    .map((kind) => ({ kind, items: result.items.filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length > 0);

  const resetAi = () => {
    setRewrite(null);
    setLetter(null);
  };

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
    resetAi();
  };

  const onFile = async (file) => {
    if (!file) return;
    setReading(true);
    setFileError("");
    try {
      setCv(await readCvFile(file, lang));
      setCvName(file.name);
      resetAi();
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
      setRewrite({ ok: true, ...(await rewriteWithLlm(job.slice(0, LIMITS.job), cv.slice(0, LIMITS.cv), missing)) });
    } catch (e) {
      setRewrite({ ok: false, error: e.message });
    } finally {
      setRewriting(false);
    }
  };

  const runLetter = async () => {
    setLettering(true);
    try {
      setLetter({ ok: true, ...(await writeLetter(job.slice(0, LIMITS.job), cv.slice(0, LIMITS.cv), missing)) });
    } catch (e) {
      setLetter({ ok: false, error: e.message });
    } finally {
      setLettering(false);
    }
  };

  return (
    <div className="app">
      <header className="hero">
        <div className="wrap hero__inner">
          <div className="hero__text">
            <h1>{t.title}</h1>
            <p>{t.intro}</p>
          </div>
          <div className="hero__side">
            <div className="lang" role="radiogroup" aria-label={t.language}>
              {["en", "de"].map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={lang === l}
                  className={lang === l ? "is-on" : ""}
                  onClick={() => setLang(l)}
                >
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <a className="hero__link" href="https://github.com/si-brigui/job-cv-matcher" target="_blank" rel="noreferrer">
              {t.source}
            </a>
          </div>
        </div>
      </header>

      <section className="desk">
        <div className="wrap sheets">
          <div className="sheet">
            <span className="clip" aria-hidden="true" />
            <div className="sheet__head">
              <label htmlFor="job">{t.jobAd}</label>
              <div className="switch" role="radiogroup" aria-label={t.jobSource}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={jobId === "own"}
                  className={jobId === "own" ? "is-on" : ""}
                  onClick={() => pickJob("own")}
                >
                  {t.ownAd}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={jobId !== "own"}
                  className={jobId !== "own" ? "is-on" : ""}
                  onClick={() => pickJob(lastSample)}
                >
                  {t.tryExample}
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
              placeholder={t.jobPlaceholder}
              spellCheck="false"
            />
          </div>

          <div className="sheet">
            <span className="clip" aria-hidden="true" />
            <div className="sheet__head">
              <label htmlFor="cv">
                {t.cv} <span className="muted">{cvLabel}</span>
              </label>
              <div className="sheet__actions">
                <button type="button" className="ghost" onClick={() => fileInput.current?.click()} disabled={reading}>
                  {reading ? t.reading : t.uploadPdf}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setCv(SAMPLE_CV.text);
                    setCvName("sample");
                    setFileError("");
                    resetAi();
                  }}
                >
                  {t.sampleCv}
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
              placeholder={t.cvPlaceholder}
              spellCheck="false"
            />
            {fileError && <p className="error">{fileError}</p>}
          </div>
        </div>
      </section>

      {empty ? (
        <section className="band">
          <p className="wrap empty">{t.empty}</p>
        </section>
      ) : (
        <>
          <section className="band">
            <div className="wrap verdict">
              <Medallion score={result.score} tone={v.tone} t={t} />
              <div className="verdict__text">
                <h2>{t.verdict[v.tone]}</h2>
                <p>
                  {t.mustCovered(result.counts.mustCovered, result.counts.must)}
                  {result.years && t.years(result.years.years)}
                </p>
                <p className="verdict__note">{t.weights}</p>
              </div>
              <ul className="tiles">
                <li className="tile tile--match">
                  <strong>{result.counts.match}</strong>
                  <span>{t.inCv}</span>
                </li>
                <li className="tile tile--related">
                  <strong>{result.counts.related}</strong>
                  <span>{t.related}</span>
                </li>
                <li className="tile tile--missing">
                  <strong>{result.counts.missing}</strong>
                  <span>{t.missing}</span>
                </li>
              </ul>
            </div>
          </section>

          <section className="report">
            <div className="wrap report__grid">
              <div className="reqs-col">
                <h3>{t.requirements}</h3>
                {groups.map((g) => (
                  <div key={g.kind} className="group">
                    <h4>
                      {t.kind[g.kind]} <span className="muted">{g.items.length}</span>
                    </h4>
                    <ul className="reqs">
                      {g.items.map((item) => (
                        <RequirementRow key={item.id} item={item} t={t} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="side">
                <div className="note">
                  <h3>{t.improve}</h3>
                  {tips.length === 0 ? (
                    <p className="muted">{t.nothingMissing}</p>
                  ) : (
                    <ol className="tips">
                      {tips.map((tip, i) => (
                        <li key={i} className={`tip tip--${tip.priority}`}>
                          {tip.text}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {result.keywords.length > 0 && (
                  <div className="note">
                    <h3>{t.repeats}</h3>
                    <div className="chips">
                      {result.keywords.map((k) => (
                        <span key={k.term} className={`chip ${k.inCv ? "chip--ok" : "chip--miss"}`}>
                          {k.term} <small>×{k.count}</small>
                        </span>
                      ))}
                    </div>
                    <p className="muted small">{t.repeatsNote}</p>
                  </div>
                )}

                {result.extras.length > 0 && (
                  <div className="note">
                    <h3>{t.otherSkills}</h3>
                    <div className="chips">
                      {result.extras.map((s) => (
                        <span key={s.id} className="chip">
                          {s.name}
                        </span>
                      ))}
                    </div>
                    <p className="muted small">{t.otherNote}</p>
                  </div>
                )}

                <div className="note note--dark">
                  <h3>{t.llmTitle}</h3>
                  {llmOn ? (
                    <>
                      <p className="small">{t.llmIntro}</p>
                      <button type="button" className="primary" onClick={runRewrite} disabled={rewriting}>
                        {rewriting ? t.writing : t.suggest}
                      </button>
                      {rewrite && !rewrite.ok && <p className="error">{rewrite.error}</p>}
                      {rewrite?.ok && (
                        <>
                          <Rewrite data={rewrite} t={t} />
                          <p className="small">{t.writtenBy(rewrite.model)}</p>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="small">{llmOn === null ? t.checking : t.llmOff}</p>
                  )}
                </div>

                {llmOn && (
                  <div className="note note--dark">
                    <h3>{t.letterTitle}</h3>
                    {result.score < LETTER_MIN_SCORE ? (
                      <p className="small">{t.letterLocked(result.score)}</p>
                    ) : (
                      <>
                        <p className="small">{t.letterIntro}</p>
                        <button type="button" className="primary" onClick={runLetter} disabled={lettering}>
                          {lettering ? t.writing : t.letterButton}
                        </button>
                        {letter && !letter.ok && <p className="error">{letter.error}</p>}
                        {letter?.ok && (
                          <>
                            <Letter
                              data={letter}
                              onChange={(text) => setLetter({ ...letter, letter: text })}
                              t={t}
                            />
                            <p className="small">{t.writtenBy(letter.model)}</p>
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="foot">
        <p className="wrap">{t.footer}</p>
      </footer>
    </div>
  );
}
