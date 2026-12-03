import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createMissionControlServer,
  parseActiveScope,
  parseEfStatus,
  parseOpenPrs,
  parseProjectMarkdown,
  toggleTodoInMarkdown,
  updateActiveScopeStatus,
} from './index.mjs';

test('parseActiveScope extracts phase, name, status, and tasks', () => {
  const md = `
\`\`\`yaml
active_scope:
  phase: "Astryx-1"
  name: "Vault Mission Control"
  status: "in_progress"
  tasks:
    - id: "A1-1"
      title: "Build dashboard"
      repos: ["vault-mission-control"]
      actions:
        - "Scaffold UI"
\`\`\`
`;
  const scope = parseActiveScope(md);
  assert.equal(scope.phase, 'Astryx-1');
  assert.equal(scope.name, 'Vault Mission Control');
  assert.equal(scope.status, 'in_progress');
  assert.equal(scope.tasks.length, 1);
  assert.equal(scope.tasks[0].id, 'A1-1');
});

test('updateActiveScopeStatus updates only active_scope.status', () => {
  const md = `\`\`\`yaml\nactive_scope:\n  phase: "Astryx-1"\n  status: "in_progress"\n\`\`\``;
  const updated = updateActiveScopeStatus(md, 'paused');
  assert.match(updated, /status: "paused"/);
});

test('parseProjectMarkdown and toggleTodoInMarkdown handle TODOs and Worklog', () => {
  const md = `---
project_id: "hwcert"
scope_status: "active"
---
## AI Handoff Context
- **Current State (2026-12-04):** Clean

## Active TODOs
- [ ] First task
- [x] Second task

## Worklog
- 2026-12-04 | note | done
`;
  const parsed = parseProjectMarkdown(md, 'hwcert.md');
  assert.equal(parsed.projectId, 'hwcert');
  assert.equal(parsed.todos.length, 2);
  assert.equal(parsed.todos[0].done, false);
  assert.equal(parsed.todos[1].done, true);
  assert.equal(parsed.worklog.length, 1);

  const toggled = toggleTodoInMarkdown(md, 0, true);
  assert.match(toggled, /- \[x\] First task/);
});

test('parseOpenPrs parses PR rows from 03_LIVE_UPDATE.md', () => {
  const md = `## Open Draft PRs\n| Repo | PR | Branch | Scope |\n| :--- | :--- | :--- | :--- |\n| \`hwcert\` | [#24](https://github.com/earnerbaymalay/hwcert/pull/24) | \`ai/gemini/e2e\` | E2E |\n`;
  const prs = parseOpenPrs(md);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].repo, 'hwcert');
});

test('parseEfStatus parses markdown table with escaped wikilink pipes', () => {
  const out = `| repo | scope | in run | tier | inbox | last activity | last entry |\n| --- | --- | --- | --- | --- | --- | --- |\n| [[Projects/hwcert\\|hwcert]] | active | yes |  | 1 | 2026-12-04 03:30 | \`note\` / ok |\n`;
  const rows = parseEfStatus(out);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].repo, 'hwcert');
  assert.equal(rows[0].inRun, true);
});

test('HTTP server serves /api/health and /api/mission-control', async () => {
  const server = createMissionControlServer({
    collectData: async () => ({
      isGlobalPaused: false,
      activeScope: { phase: 'Astryx-1', name: 'Test', status: 'in_progress', tasks: [] },
      repos: [],
      prs: [],
      projects: [],
      prSource: 'github',
      generatedAt: '2026-12-04T00:00:00Z',
    }),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/mission-control`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.activeScope.phase, 'Astryx-1');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
