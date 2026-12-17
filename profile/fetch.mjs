import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(await readFile(path.join(HERE, 'config.json'), 'utf8'));
if (!process.env.GITHUB_TOKEN) {
  console.log('No GITHUB_TOKEN set — skipping the fetch. Cards will use sample data.');
  process.exit(0);
}
const to = new Date(); const from = new Date(to.getTime() - 365 * 864e5);
const query = `query ($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100) {
      totalCount
      nodes { name stargazerCount primaryLanguage { name }
        languages(first: 12, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } } }
    }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
  }
}`;
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': `${cfg.username}-profile-cards`, 'content-type': 'application/json' },
  body: JSON.stringify({ query, variables: { login: cfg.username, from: from.toISOString(), to: to.toISOString() } }),
});
if (!res.ok) throw new Error(`GitHub GraphQL ${res.status}`);
const json = await res.json();
if (json.errors || !json.data?.user) throw new Error(JSON.stringify(json.errors ?? 'no user'));
const u = json.data.user; const cc = u.contributionsCollection;
const langMap = new Map();
for (const r of u.repositories.nodes) for (const e of r.languages.edges)
  langMap.set(e.node.name, (langMap.get(e.node.name) ?? 0) + e.size);
const weeks = cc.contributionCalendar.weeks.map(w => w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount })));
const days = weeks.flat();
function streaks(days) {
  let longest = { days: 0, start: null, end: null }, run = 0, runStart = null;
  for (const d of days) {
    if (d.count > 0) { if (!run) runStart = d.date; run++; if (run > longest.days) longest = { days: run, start: runStart, end: d.date }; }
    else run = 0;
  }
  let i = days.length - 1; if (i >= 0 && days[i].count === 0) i--;
  let cur = 0, curStart = null, curEnd = null;
  for (; i >= 0 && days[i].count > 0; i--) { cur++; curStart = days[i].date; curEnd ??= days[i].date; }
  return { current: { days: cur, start: cur ? curStart : null, end: cur ? curEnd : null }, longest };
}
const out = {
  fetchedAt: new Date().toISOString(), login: cfg.username,
  followers: u.followers.totalCount, repoCount: u.repositories.totalCount,
  stars: u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0),
  commits: cc.totalCommitContributions, pullRequests: cc.totalPullRequestContributions,
  issues: cc.totalIssueContributions, totalContributions: cc.contributionCalendar.totalContributions,
  languages: [...langMap].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
  repos: u.repositories.nodes.map(r => ({ name: r.name, stars: r.stargazerCount, language: r.primaryLanguage?.name ?? null })),
  calendar: { weeks }, streaks: streaks(days),
};
await mkdir(path.join(HERE, 'data'), { recursive: true });
await writeFile(path.join(HERE, 'data', 'github.json'), JSON.stringify(out, null, 2));
console.log('Wrote profile/data/github.json');
