export function suggestions(result, limit = 6) {
  const out = [];
  const missing = result.items.filter((i) => i.status === "missing");
  const missingMust = missing.filter((i) => i.kind === "must");
  const related = result.items.filter((i) => i.status === "related");
  const missingTasks = missing.filter((i) => i.kind === "task" || i.kind === "other");
  const missingNice = missing.filter((i) => i.kind === "nice");

  for (const i of missingMust.filter((i) => !i.soft)) {
    out.push({
      priority: "high",
      text: `${i.name} is required. If you have used it in a course, project or job, add it with one concrete example. If not, it is the first thing to learn for this role.`,
    });
  }
  for (const i of missingMust.filter((i) => i.soft)) {
    out.push({
      priority: "medium",
      text: `The ad asks for ${i.name.toLowerCase()}. Do not just list the word, show it with a fact from a project or job.`,
    });
  }
  for (const i of related) {
    out.push({
      priority: "medium",
      text: `You list ${i.via.name}, which is close to ${i.name}. Make the link visible, for example "${i.via.name} (transferable to ${i.name})".`,
    });
  }
  for (const i of missingTasks) {
    out.push({
      priority: "medium",
      text: `${i.name} is part of the daily work in this role, but your CV does not mention it.`,
    });
  }
  for (const k of result.keywords.filter((k) => !k.inCv).slice(0, 2)) {
    out.push({
      priority: "low",
      text: `The ad uses "${k.term}" ${k.count} times, your CV never does. If it fits your experience, use the same words.`,
    });
  }
  if (result.years) {
    out.push({
      priority: "low",
      text: `The ad asks for ${result.years.years}+ years of experience. Count internships, working student jobs and larger projects, and put dates next to them.`,
    });
  }
  for (const i of missingNice) {
    out.push({
      priority: "low",
      text: `${i.name} is nice to have. A short course or a small project would close this gap.`,
    });
  }
  return out.slice(0, limit);
}
