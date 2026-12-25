#!/usr/bin/env node
/**
 * Generates a beautified Markdown changelog from Conventional Commits.
 * Usage: node scripts/generate-changelog.mjs <new-tag> [previous-tag] [output-path]
 */
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const SECTIONS = [
  { key: "feat", title: "✨ Features", match: /^(feat)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "fix", title: "🐛 Bug Fixes", match: /^(fix)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "perf", title: "⚡ Performance", match: /^(perf)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "style", title: "🎨 UI & Styling", match: /^(style)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "refactor", title: "♻️ Refactoring", match: /^(refactor)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "docs", title: "📚 Documentation", match: /^(docs)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "test", title: "🧪 Tests", match: /^(test)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "chore", title: "🔧 Maintenance & CI", match: /^(chore|ci|build)(\(([^)]+)\))?(!)?:\s*(.+)$/i },
  { key: "other", title: "📦 Other Changes", match: null }
];

const newTag = process.argv[2] || "HEAD";
const explicitPrevTag = process.argv[3] || "";
const outputPath = process.argv[4] || "";

function git(cmd) {
  return execSync(cmd, { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 }).trim();
}

function resolveRepoUrl() {
  if (process.env.GITHUB_REPOSITORY) {
    return `https://github.com/${process.env.GITHUB_REPOSITORY}`;
  }
  try {
    const remote = git("git config --get remote.origin.url");
    const match = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
    if (match) return `https://github.com/${match[1]}`;
  } catch {
    // Ignore when no remote is configured.
  }
  return "";
}

function resolvePreviousTag() {
  if (explicitPrevTag) return explicitPrevTag;
  try {
    const candidates = git("git tag --sort=-creatordate --list 'v*'").split("\n").filter(Boolean);
    return candidates.find((tag) => tag !== newTag) || "";
  } catch {
    return "";
  }
}

function capitalize(text) {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parseCommits(range) {
  const sep = "\x1e";
  const fieldSep = "\x1f";
  const format = `%H${fieldSep}%h${fieldSep}%s${fieldSep}%b${sep}`;
  const raw = git(`git log ${range} --no-merges --pretty=format:"${format}"`);
  if (!raw) return [];

  return raw
    .split(sep)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [fullHash, shortHash, subject = "", body = ""] = entry.split(fieldSep);
      return {
        fullHash: fullHash.trim(),
        shortHash: shortHash.trim(),
        subject: subject.trim(),
        body: body.trim()
      };
    });
}

function extractBodyHighlights(body) {
  if (!body) return [];
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean);

  const highlights = [];
  for (const line of lines) {
    if (/^(co-authored-by|signed-off-by):/i.test(line.trim())) continue;
    const trimmed = line.trim();
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const content = trimmed.slice(2).trim();
      highlights.push(content.endsWith(":") ? `**${content}**` : content);
    }
  }
  return highlights.slice(0, 12);
}

function formatEntry(commit, repoUrl, scope, summary, isBreaking) {
  const link = repoUrl ? `([\`${commit.shortHash}\`](${repoUrl}/commit/${commit.fullHash}))` : `(\`${commit.shortHash}\`)`;
  const scopePrefix = scope ? `**${scope}:** ` : "";
  const breakingTag = isBreaking ? "**BREAKING** " : "";
  let line = `- ${breakingTag}${scopePrefix}${capitalize(summary)} ${link}`;

  const highlights = extractBodyHighlights(commit.body);
  if (highlights.length > 0) {
    const subLines = highlights.map((item) => `  - ${item}`).join("\n");
    line += `\n${subLines}`;
  }
  return line;
}

const repoUrl = resolveRepoUrl();
const previousTag = resolvePreviousTag();
const range = previousTag ? `${previousTag}..HEAD` : "HEAD";
const commits = parseCommits(range);

const buckets = new Map(SECTIONS.map((s) => [s.key, []]));
const breakingChanges = [];

for (const commit of commits) {
  let matched = false;
  for (const section of SECTIONS) {
    if (!section.match) continue;
    const m = commit.subject.match(section.match);
    if (!m) continue;
    const scope = m[3] ? m[3].trim() : "";
    const isBreaking = Boolean(m[4]) || /^BREAKING CHANGE:/im.test(commit.body);
    const summary = m[5].trim();
    const formatted = formatEntry(commit, repoUrl, scope, summary, isBreaking);
    buckets.get(section.key).push(formatted);
    if (isBreaking) breakingChanges.push(formatted);
    matched = true;
    break;
  }

  if (!matched) {
    const isBreaking = /^BREAKING CHANGE:/im.test(commit.body);
    const formatted = formatEntry(commit, repoUrl, "", commit.subject, isBreaking);
    buckets.get("other").push(formatted);
    if (isBreaking) breakingChanges.push(formatted);
  }
}

const nonEmptySections = SECTIONS.filter((s) => buckets.get(s.key).length > 0);
const dateStr = new Date().toISOString().slice(0, 10);

const lines = [];
lines.push(`# 🚀 SnapTab ${newTag}`);
lines.push("");
lines.push(
  previousTag
    ? `> Released on **${dateStr}** · **${commits.length}** ${commits.length === 1 ? "change" : "changes"} since [\`${previousTag}\`](${repoUrl ? `${repoUrl}/releases/tag/${previousTag}` : ""})`
    : `> Released on **${dateStr}** · Initial release with **${commits.length}** ${commits.length === 1 ? "change" : "changes"}`
);
lines.push("");

if (breakingChanges.length > 0) {
  lines.push("## ⚠️ Breaking Changes");
  lines.push("");
  lines.push(...breakingChanges);
  lines.push("");
}

if (commits.length === 0) {
  lines.push("_No new commits since the previous release._");
  lines.push("");
} else {
  for (const section of nonEmptySections) {
    lines.push(`## ${section.title}`);
    lines.push("");
    lines.push(...buckets.get(section.key));
    lines.push("");
  }
}

lines.push("## 📥 Installation Assets");
lines.push("");
lines.push("| Asset | Browser | Notes |");
lines.push("| --- | --- | --- |");
lines.push(`| \`snaptab-${newTag}.zip\` | Chrome / Edge / Brave | Extract and load via **Developer mode → Load unpacked** |`);
lines.push(`| \`snaptab-${newTag}.crx\` | Chrome / Chromium | Signed CRX3 package |`);
lines.push("");

if (repoUrl && previousTag) {
  lines.push(`---`);
  lines.push("");
  lines.push(`**Full Changelog**: ${repoUrl}/compare/${previousTag}...${newTag}`);
  lines.push("");
}

const markdown = `${lines.join("\n").trim()}\n`;

if (outputPath) {
  writeFileSync(outputPath, markdown, "utf8");
} else {
  process.stdout.write(markdown);
}
