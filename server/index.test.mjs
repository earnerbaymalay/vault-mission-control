import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseActiveScope,
  parseOpenPrs,
  parseProjectMarkdown,
  parseEfStatus,
  createMissionControlServer,
} from './index.mjs';

test('parseActiveScope extracts phase, name, status, and tasks', () => {
  const sample = `
---
doc_role: "editable-config"
---

\`\`\`yaml
workspace:
  obsidian_vault: "C:\\\\Vault"

active_scope:
  phase: "Astryx-1"
  name: "Vault Mission Control (Concept #1)"
  status: "in_progress" # ready | in_progress | paused | complete
  tasks:
    - id: "A1-1"
      title: "Vault Mission Control — Read-only status + PR table"
      repos: ["vault-mission-control"]
      actions:
        - "Scaffold React 19 + Vite + Astryx app"
        - "Add tiny Node API server"

other_section:
  foo: "bar"
\`\`\`
`;

  const parsed = parseActiveScope(sample);
  assert.equal(parsed.phase, 'Astryx-1');
  assert.equal(parsed.name, 'Vault Mission Control (Concept #1)');
  assert.equal(parsed.status, 'in_progress');
  assert.equal(parsed.tasks.length, 1);
  assert.deepEqual(parsed.tasks[0], {
    id: 'A1-1',
    title: 'Vault Mission Control — Read-only status + PR table',
    repos: ['vault-mission-control'],
    actions: [
      'Scaffold React 19 + Vite + Astryx app',
      'Add tiny Node API server',
    ],
  });
});

test('parseOpenPrs parses single and grouped PR rows from 03_LIVE_UPDATE.md', () => {
  const sample = `
## Current Run Status
- **Active Scope:** Astryx-1

## Open Draft PRs Awaiting \`@earnerbaymalay\` Review
_Note_

| Repo | PR | Branch | Scope |
| :--- | :--- | :--- | :--- |
| \`promptpack-marketplace\` | [#6](https://github.com/earnerbaymalay/promptpack-marketplace/pull/6) | \`ai/antigravity/p0-security-and-ci\` | Phase 1 P0/P1 |
| \`hwcert\` / \`hwcert-verifier\` | [#22](https://github.com/earnerbaymalay/hwcert/pull/22) / [#6](https://github.com/earnerbaymalay/hwcert-verifier/pull/6) | \`ai/claude/portable-build\` | P3-1: CODEOWNERS |

### Needs a human decision
- Something else
`;

  const prs = parseOpenPrs(sample);
  assert.equal(prs.length, 2);
  assert.deepEqual(prs[0], {
    repo: 'promptpack-marketplace',
    pr: '#6',
    url: 'https://github.com/earnerbaymalay/promptpack-marketplace/pull/6',
    links: [
      {
        label: '#6',
        url: 'https://github.com/earnerbaymalay/promptpack-marketplace/pull/6',
      },
    ],
    branch: 'ai/antigravity/p0-security-and-ci',
    scope: 'Phase 1 P0/P1',
  });
  assert.equal(prs[1].repo, 'hwcert / hwcert-verifier');
  assert.equal(prs[1].pr, '#22 / #6');
  assert.equal(prs[1].links.length, 2);
});

test('parseProjectMarkdown extracts frontmatter and AI Handoff Context', () => {
  const sample = `---
project_id: "vault-mission-control"
studio: "Palexus"
repo_url: "local"
status: "active"
priority: "P1"
primary_stack: "React 19, TypeScript, Vite, Astryx, Node.js"
default_branch: "main"
tags:
  - palexus
  - astryx
---

# Vault Mission Control

## AI Handoff Context (Pickup / Drop-Off)
- **Current State (2026-12-04):** Initialized under Astryx-1.
- **Active AI Branch:** \`ai/gemini/vault-mission-control\`
- **Immediate Next Step:** Build first slice.
- **Known Blockers / Gotchas:** None.
- **Verification Command:** \`npm run build && npm test\`

## Active TODOs
- [ ] Item
`;

  const project = parseProjectMarkdown(sample, 'vault-mission-control.md');
  assert.equal(project.projectId, 'vault-mission-control');
  assert.equal(project.priority, 'P1');
  assert.deepEqual(project.tags, ['palexus', 'astryx']);
  assert.deepEqual(project.handoff, {
    currentState: 'Initialized under Astryx-1.',
    activeBranch: 'ai/gemini/vault-mission-control',
    immediateNextStep: 'Build first slice.',
    blockers: 'None.',
    verificationCommand: 'npm run build && npm test',
  });
});

test('parseEfStatus parses markdown table with escaped wikilink pipes', () => {
  const sample = `## Repo Status (auto — earnflow)
_2026-12-04 03:38 · hint_

| repo | scope | in run | tier | inbox | last activity | last entry |
| --- | --- | --- | --- | --- | --- | --- |
| [[Projects/vault-mission-control\\|vault-mission-control]] | active | yes |  | 3 | 2026-12-04 03:37 | \`note\` / \`-\` / commence |
| [[Projects/astryx-agent-browser\\|astryx-agent-browser]] | active |  | worker |  | 2026-12-03 01:36 | \`note\` / \`-\` / end |
`;

  const rows = parseEfStatus(sample);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    repo: 'vault-mission-control',
    scope: 'active',
    inRun: true,
    tier: '',
    inbox: 3,
    lastActivity: '2026-12-04 03:37',
    lastEntry: '`note` / `-` / commence',
  });
  assert.deepEqual(rows[1], {
    repo: 'astryx-agent-browser',
    scope: 'active',
    inRun: false,
    tier: 'worker',
    inbox: 0,
    lastActivity: '2026-12-03 01:36',
    lastEntry: '`note` / `-` / end',
  });
});

test('HTTP server serves /api/health, /api/mission-control, and 404', async (t) => {
  const mockPayload = {
    activeScope: { phase: 'Astryx-1', name: 'Test', status: 'in_progress', tasks: [] },
    repos: [],
    prs: [],
    projects: [],
    generatedAt: '2026-12-04T00:00:00.000Z',
  };

  const server = createMissionControlServer({
    collectData: async () => mockPayload,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);

  const mcRes = await fetch(`${baseUrl}/api/mission-control`);
  assert.equal(mcRes.status, 200);
  const mcJson = await mcRes.json();
  assert.deepEqual(mcJson, mockPayload);

  const notFoundRes = await fetch(`${baseUrl}/api/missing`);
  assert.equal(notFoundRes.status, 404);
});
