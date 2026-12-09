# Job ↔ CV Matcher

**Live demo:** [cvjobmatcher.netlify.app](https://cvjobmatcher.netlify.app/)

Compare a job ad with a CV and see, line by line, which requirements the CV covers.
Every result is explainable: for each skill you see the line in the ad that asks for it and the line in the CV that proves it.
The matching runs entirely in the browser. An LLM is optional and only used for tailored CV bullet points and a cover letter draft.
The interface is available in English and German.

![Job ad and CV side by side](docs/01-overview.jpg)

![Score with covered, related and missing skills](docs/02-score.jpg)

## What it does

- **Skill extraction** from free text in English and German, based on a taxonomy of about 80 skills with aliases
  (for example "maschinelles Lernen" → Machine Learning, "k8s" → Kubernetes) and word-boundary rules
  so that "JavaScript" is not read as Java and "C++" is not read as C.
- **Requirement classification** using section headers ("Your profile", "Dein Profil", "Nice to have", "Wünschenswert", …)
  and cues inside a line ("German is a plus"). The benefits section is ignored.
- **Alternatives** like "PyTorch or TensorFlow" are treated as one requirement that either skill satisfies.
- **Weighted score**: must-haves count 3×, daily tasks 2×, nice-to-haves 1×. Soft skills count half.
  A related skill (JavaScript for TypeScript, SQL for ETL) gives half credit.
- **Suggestions** ordered by priority: missing must-haves first, then related skills to make visible,
  repeated words from the ad that the CV never uses, and required years of experience.
- **PDF upload** for the CV (text is extracted in the browser with pdf.js).
- **Optional LLM rewrite**: a serverless function sends the ad, the CV and the list of missing skills to a model
  and asks for three tailored bullet points as JSON. Each bullet carries the CV line it is based on,
  and the server drops any bullet whose source is not found in the CV. The biggest gap may only be picked from the missing skills.
- **Optional cover letter** from a 50% match upwards: three short paragraphs in the language of the ad, built only from CV facts,
  with a list of banned filler phrases. Contact data is kept only if it appears in the CV or the ad.
  The letter opens in an editor with a live preview (header, date, recipient, subject) and downloads as a formatted PDF or as TXT.
- **English and German interface**, including the suggestions. The choice is remembered in the browser.
- Inputs are size-limited, answers are capped at 600 tokens (900 for letters), and each IP can make 20 requests per hour.

## Screenshots

What happens when you press the LLM buttons:

![Bullet points: before, while writing, result](docs/11-bullets-flow.jpg)

![Cover letter: before, while writing, ready](docs/12-letter-flow.jpg)

<details>
<summary>Full page with results, bullet points and cover letter</summary>

![Full page](docs/00-full-page.jpg)

</details>

| Requirements with evidence | Prioritised suggestions |
| --- | --- |
| ![Requirements with the ad line and the CV line](docs/03-requirements.jpg) | ![Suggestions](docs/04-suggestions.jpg) |

| LLM bullet points with their CV source | Cover letter locked below 50% |
| --- | --- |
| ![LLM bullet points](docs/05-llm-bullets.jpg) | ![Cover letter locked](docs/08-letter-locked.jpg) |

Cover letter editor with live preview:

![Cover letter editor](docs/06-cover-letter.jpg)

| PDF export | German interface | Mobile |
| --- | --- | --- |
| ![Cover letter PDF](docs/09-letter-pdf.jpg) | ![German interface](docs/07-german.jpg) | ![Mobile](docs/10-mobile.jpg) |

The sample job ads, the sample CV and the LLM answers in these screenshots are fictional examples.

## Run locally

```bash
npm install
npm run dev
npm test
```

## Optional LLM

The app works without any key. To enable the rewrite button on Netlify, set these environment variables:

| Variable | Value |
| --- | --- |
| `LLM_API_KEY` | API key of any OpenAI-compatible provider |
| `LLM_BASE_URL` | optional, defaults to `https://openrouter.ai/api/v1` |
| `LLM_MODEL` | optional, defaults to `meta-llama/llama-3.3-70b-instruct` |
| `LLM_MONTHLY_LIMIT` | optional, LLM requests per calendar month for the whole site, default `3000` |

`GROQ_API_KEY` (and `GROQ_MODEL`) still work as a shortcut for Groq.

- Each visitor can make 20 requests per hour, and the whole site at most `LLM_MONTHLY_LIMIT` per calendar month. The monthly counter is stored in Netlify Blobs, so it survives restarts. When it is reached, the app falls back to search-only until the 1st.
- Use prepaid credits without auto top-up (for example on OpenRouter) and a per-key spending limit. Then the provider refuses requests when the money is used up instead of billing more.

The key stays on the server. The browser only talks to `/.netlify/functions/llm`.

## Project structure

```
src/match/skills.js        skill taxonomy with aliases and related skills
src/match/extract.js       skill detection, evidence lines, years of experience
src/match/requirements.js  sections, nice-to-have cues, alternatives, weights
src/match/match.js         matching, score, verdict
src/match/keywords.js      repeated words in the ad that the CV does not use
src/match/suggest.js       prioritised suggestions in English and German
src/match/prompt.js        LLM prompts, request validation, answer parsing
src/match/letter.js        cover letter layout, TXT and PDF export
src/i18n.js                interface texts in English and German
netlify/functions/llm.mjs  serverless function with rate limit
src/samples/               fictional job ads and a fictional CV
```

## Limits

This is keyword and rule based matching, not a hiring decision. It does not understand how deep someone's experience is,
and a skill that is described without its name will be missed. Use it to find gaps and wording problems, not to rank people.

## License

MIT
