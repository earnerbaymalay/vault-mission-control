import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);

export const DEFAULT_PORT = Number(process.env.PORT) || 4173;
export const DEFAULT_VAULT_DIR =
  process.env.VAULT_DIR || path.join(os.homedir(), 'Desktop', 'AI CLI WORK', 'obsidian-vault');
export const DEFAULT_EF_PATH =
  process.env.EF_BIN_PATH || path.join(os.homedir(), 'AIBrain', 'earnflow', 'bin', 'ef.mjs');
export const DEFAULT_OWNER = process.env.GH_OWNER || 'earnerbaymalay';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function stripInlineComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && line[i - 1] !== '\\') {
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i).trimEnd();
      }
    }
  }
  return line;
}

function parseInlineArray(raw) {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) {
    return [];
  }
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  return inner
    .split(',')
    .map((item) => stripQuotes(item))
    .filter(Boolean);
}

/**
 * Parse the `active_scope` block from 04_CONFIG_AND_SCOPE.md.
 */
export function parseActiveScope(markdown) {
  const result = {
    phase: '',
    name: '',
    status: 'unknown',
    tasks: [],
  };

  const yamlMatch = markdown.match(/```ya?ml\r?\n([\s\S]*?)```/i);
  const source = yamlMatch ? yamlMatch[1] : markdown;
  const lines = source.split(/\r?\n/);

  let inActiveScope = false;
  let activeScopeIndent = 0;
  let inTasks = false;
  let tasksIndent = 0;
  let currentTask = null;
  let inActions = false;
  let actionsIndent = 0;

  for (const rawLine of lines) {
    const clean = stripInlineComment(rawLine);
    if (!clean.trim()) continue;

    const indent = clean.search(/\S/);
    const trimmed = clean.trim();

    if (!inActiveScope) {
      if (/^active_scope\s*:/.test(trimmed)) {
        inActiveScope = true;
        activeScopeIndent = indent;
      }
      continue;
    }

    if (indent <= activeScopeIndent) {
      break;
    }

    if (inActions && indent <= actionsIndent && !trimmed.startsWith('- ')) {
      inActions = false;
    }

    if (inTasks && indent <= tasksIndent && !trimmed.startsWith('- ')) {
      inTasks = false;
      currentTask = null;
    }

    if (inActions && trimmed.startsWith('- ')) {
      if (currentTask) {
        currentTask.actions.push(stripQuotes(trimmed.slice(2)));
      }
      continue;
    }

    if (inTasks && trimmed.startsWith('- ')) {
      const rest = trimmed.slice(2).trim();
      currentTask = {
        id: '',
        title: '',
        repos: [],
        actions: [],
      };
      result.tasks.push(currentTask);
      const kv = rest.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
      if (kv) {
        const [, key, val] = kv;
        if (key === 'id') currentTask.id = stripQuotes(val);
        else if (key === 'title') currentTask.title = stripQuotes(val);
        else if (key === 'repos') currentTask.repos = parseInlineArray(val);
      }
      continue;
    }

    const kv = trimmed.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const [, key, val] = kv;

    if (currentTask && indent > tasksIndent) {
      if (key === 'id') currentTask.id = stripQuotes(val);
      else if (key === 'title') currentTask.title = stripQuotes(val);
      else if (key === 'repos') currentTask.repos = parseInlineArray(val);
      else if (key === 'actions') {
        inActions = true;
        actionsIndent = indent;
      }
      continue;
    }

    if (key === 'phase') result.phase = stripQuotes(val);
    else if (key === 'name') result.name = stripQuotes(val);
    else if (key === 'status') result.status = stripQuotes(val);
    else if (key === 'tasks') {
      inTasks = true;
      tasksIndent = indent;
    }
  }

  return result;
}

/**
 * Update `active_scope.status` inside 04_CONFIG_AND_SCOPE.md.
 */
export function updateActiveScopeStatus(markdown, newStatus) {
  const allowed = new Set(['ready', 'in_progress', 'paused', 'complete']);
  if (!allowed.has(newStatus)) {
    throw new Error(`Invalid scope status: ${newStatus}`);
  }
  const lines = markdown.split(/\r?\n/);
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  let inActiveScope = false;
  let activeScopeIndent = 0;
  let updated = false;

  for (let i = 0; i < lines.length; i += 1) {
    const clean = stripInlineComment(lines[i]);
    const trimmed = clean.trim();
    const indent = clean.search(/\S/);
    if (!inActiveScope) {
      if (/^active_scope\s*:/.test(trimmed)) {
        inActiveScope = true;
        activeScopeIndent = indent;
      }
      continue;
    }
    if (trimmed && indent <= activeScopeIndent) break;
    const match = lines[i].match(/^(\s*status\s*:\s*)(["']?)([A-Za-z0-9_-]+)\2(.*)$/);
    if (match && indent > activeScopeIndent) {
      lines[i] = `${match[1]}"${newStatus}"${match[4]}`;
      updated = true;
      break;
    }
  }

  if (!updated) {
    throw new Error('Could not locate active_scope.status in 04_CONFIG_AND_SCOPE.md');
  }
  return lines.join(eol);
}

function splitMarkdownTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  const placeholder = '__ESCAPED_PIPE__';
  const safe = trimmed.replace(/\\\|/g, placeholder);
  const parts = safe.split('|');
  if (parts.length < 3) return null;
  return parts
    .slice(1, parts[parts.length - 1].trim() === '' ? -1 : parts.length)
    .map((cell) => cell.replace(new RegExp(placeholder, 'g'), '|').trim());
}

function isSeparatorRow(cells) {
  return cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function stripBackticks(text) {
  return text.replace(/`([^`]*)`/g, '$1').trim();
}

/**
 * Parse the Open Draft PRs table from 03_LIVE_UPDATE.md.
 */
export function parseOpenPrs(markdown) {
  const lines = markdown.split(/\r?\n/);
  let inPrSection = false;
  let tableStarted = false;
  const prs = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^##\s+Open Draft PRs/i.test(trimmed)) {
      inPrSection = true;
      tableStarted = false;
      continue;
    }

    if (!inPrSection) continue;

    if (/^#{1,3}\s+/.test(trimmed)) {
      break;
    }

    const cells = splitMarkdownTableRow(trimmed);
    if (!cells) {
      if (tableStarted && trimmed === '') {
        break;
      }
      continue;
    }

    if (isSeparatorRow(cells)) {
      tableStarted = true;
      continue;
    }

    if (!tableStarted && cells[0].toLowerCase() === 'repo') {
      tableStarted = true;
      continue;
    }

    if (cells.length >= 4) {
      const [repoRaw, prRaw, branchRaw, scopeRaw] = cells;
      const links = [];
      const linkRe = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
      let match;
      while ((match = linkRe.exec(prRaw)) !== null) {
        links.push({ label: match[1], url: match[2] });
      }
      const prLabel = links.length > 0 ? links.map((l) => l.label).join(' / ') : stripBackticks(prRaw);

      prs.push({
        repo: stripBackticks(repoRaw),
        number: null,
        pr: prLabel,
        title: scopeRaw.trim(),
        url: links[0]?.url || null,
        links,
        branch: stripBackticks(branchRaw),
        scope: scopeRaw.trim(),
        isDraft: true,
        isDependabot: false,
      });
    }
  }

  return prs;
}

/**
 * Parse YAML frontmatter, AI Handoff Context, Active TODOs, and Worklog from Projects/*.md.
 */
export function parseProjectMarkdown(markdown, filename = '') {
  const frontmatter = {};
  let body = markdown;

  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const fmLines = fmMatch[1].split(/\r?\n/);
    body = fmMatch[2];
    let currentListKey = null;

    for (const rawLine of fmLines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      if (trimmed.startsWith('- ') && currentListKey) {
        if (!Array.isArray(frontmatter[currentListKey])) {
          frontmatter[currentListKey] = [];
        }
        frontmatter[currentListKey].push(stripQuotes(trimmed.slice(2)));
        continue;
      }

      const kv = trimmed.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
      if (kv) {
        const [, key, val] = kv;
        if (val === '') {
          frontmatter[key] = [];
          currentListKey = key;
        } else if (val.startsWith('[') && val.endsWith(']')) {
          frontmatter[key] = parseInlineArray(val);
          currentListKey = null;
        } else {
          frontmatter[key] = stripQuotes(val);
          currentListKey = null;
        }
      }
    }
  }

  const handoff = {
    currentState: '',
    activeBranch: '',
    immediateNextStep: '',
    blockers: '',
    verificationCommand: '',
  };

  const handoffMatch = body.match(/##\s+AI Handoff Context[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n##\s+|$)/i);
  if (handoffMatch) {
    const sectionLines = handoffMatch[1].split(/\r?\n/);
    for (const line of sectionLines) {
      const bullet = line.match(/^\s*-\s+\*\*([^*:]+)(?::)?\*\*:?\s*(.+)$/);
      if (!bullet) continue;
      const label = bullet[1].toLowerCase();
      const value = bullet[2].trim();
      if (label.startsWith('current state')) handoff.currentState = value;
      else if (label.startsWith('active ai branch')) handoff.activeBranch = stripBackticks(value);
      else if (label.startsWith('immediate next step')) handoff.immediateNextStep = value;
      else if (label.startsWith('known blockers')) handoff.blockers = value;
      else if (label.startsWith('verification command')) handoff.verificationCommand = stripBackticks(value);
    }
  }

  const todos = [];
  const todosMatch = body.match(/##\s+Active TODOs[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n##\s+|$)/i);
  if (todosMatch) {
    const todoLines = todosMatch[1].split(/\r?\n/);
    for (const line of todoLines) {
      const m = line.match(/^\s*-\s+\[([ xX])\]\s+(.+)$/);
      if (m) {
        todos.push({
          index: todos.length,
          done: m[1].toLowerCase() === 'x',
          text: m[2].trim(),
        });
      }
    }
  }

  const worklog = [];
  const worklogMatch = body.match(/##\s+Worklog[^\r\n]*\r?\n([\s\S]*?)(?=\r?\n##\s+|$)/i);
  if (worklogMatch) {
    const wlLines = worklogMatch[1]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('- '));
    worklog.push(...wlLines.slice(-6).reverse().map((l) => stripBackticks(l.slice(2))));
  }

  const fallbackId = filename ? path.basename(filename, path.extname(filename)) : '';

  return {
    projectId: frontmatter.project_id || fallbackId,
    studio: frontmatter.studio || '',
    repoUrl: frontmatter.repo_url || '',
    status: frontmatter.status || '',
    scopeStatus: frontmatter.scope_status || 'active',
    priority: frontmatter.priority || '',
    primaryStack: frontmatter.primary_stack || '',
    defaultBranch: frontmatter.default_branch || '',
    tags: Array.isArray(frontmatter.tags) ? frontmatter.tags : [],
    handoff,
    todos,
    worklog,
  };
}

/**
 * Toggle a TODO checkbox in `## Active TODOs` of a Projects/*.md file.
 */
export function toggleTodoInMarkdown(markdown, todoIndex, done) {
  const lines = markdown.split(/\r?\n/);
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  let inTodos = false;
  let currentIdx = 0;
  let updated = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^##\s+Active TODOs/i.test(trimmed)) {
      inTodos = true;
      continue;
    }
    if (inTodos && /^##\s+/.test(trimmed)) {
      break;
    }
    if (inTodos) {
      const m = lines[i].match(/^(\s*-\s+\[)([ xX])(\]\s+.+)$/);
      if (m) {
        if (currentIdx === todoIndex) {
          lines[i] = `${m[1]}${done ? 'x' : ' '}${m[3]}`;
          updated = true;
          break;
        }
        currentIdx += 1;
      }
    }
  }

  if (!updated) {
    throw new Error(`TODO index ${todoIndex} not found`);
  }
  return lines.join(eol);
}

function extractRepoName(cell) {
  const wikiMatch = cell.match(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/);
  if (wikiMatch) {
    const name = wikiMatch[1].trim();
    const slashIdx = name.lastIndexOf('/');
    return slashIdx >= 0 ? name.slice(slashIdx + 1) : name;
  }
  return stripBackticks(cell);
}

/**
 * Parse `ef.mjs status` markdown table output into structured repo rows.
 */
export function parseEfStatus(output) {
  const lines = output.split(/\r?\n/);
  const repos = [];
  let headerSeen = false;

  for (const line of lines) {
    const cells = splitMarkdownTableRow(line);
    if (!cells) continue;

    if (isSeparatorRow(cells)) {
      headerSeen = true;
      continue;
    }

    if (!headerSeen && cells[0].toLowerCase() === 'repo') {
      headerSeen = true;
      continue;
    }

    if (headerSeen && cells.length >= 7) {
      const [repoCell, scope, inRun, tier, inbox, lastActivity, lastEntry] = cells;
      const inboxNum = inbox.trim() === '' ? 0 : Number.parseInt(inbox.trim(), 10);
      repos.push({
        repo: extractRepoName(repoCell),
        scope: scope.trim(),
        inRun: inRun.trim().toLowerCase() === 'yes',
        tier: tier.trim(),
        inbox: Number.isNaN(inboxNum) ? 0 : inboxNum,
        lastActivity: lastActivity.trim(),
        lastEntry: stripBackticks(lastEntry),
      });
    }
  }

  return repos;
}

async function readOptionalFile(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function loadProjects(projectsDir) {
  let entries;
  try {
    entries = await fs.readdir(projectsDir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }

  const mdFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();

  return Promise.all(
    mdFiles.map(async (file) => {
      const content = await fs.readFile(path.join(projectsDir, file), 'utf8');
      return parseProjectMarkdown(content, file);
    })
  );
}

async function runEfStatus(efPath) {
  try {
    const { stdout } = await execFileAsync('node', [efPath, 'status'], {
      timeout: 15000,
      windowsHide: true,
    });
    return stdout;
  } catch {
    return '';
  }
}

async function fetchLiveOpenPrs(owner = DEFAULT_OWNER) {
  try {
    const { stdout } = await execFileAsync(
      'gh',
      ['search', 'prs', '--owner', owner, '--state', 'open', '--limit', '100', '--json', 'repository,number,title,url,isDraft,author'],
      { timeout: 8000, windowsHide: true }
    );
    const items = JSON.parse(stdout);
    return items.map((item) => {
      const repoName = item.repository?.name || item.repository?.nameWithOwner?.split('/')[1] || 'unknown';
      const authorLogin = item.author?.login || '';
      const isDependabot = authorLogin.includes('dependabot');
      return {
        repo: repoName,
        number: item.number,
        pr: `#${item.number}`,
        title: item.title,
        url: item.url,
        links: [{ label: `#${item.number}`, url: item.url }],
        branch: isDependabot ? 'dependabot' : 'feature',
        scope: item.title,
        isDraft: Boolean(item.isDraft),
        isDependabot,
      };
    });
  } catch {
    return null;
  }
}

/**
 * Collect all Mission Control data from the vault, earnflow CLI, and GitHub.
 */
export async function collectMissionControlData({
  vaultDir = DEFAULT_VAULT_DIR,
  efPath = DEFAULT_EF_PATH,
} = {}) {
  const [isGlobalPaused, configMd, liveUpdateMd, projects, efOutput, livePrs] = await Promise.all([
    fileExists(path.join(vaultDir, 'PAUSE')),
    readOptionalFile(path.join(vaultDir, '04_CONFIG_AND_SCOPE.md')),
    readOptionalFile(path.join(vaultDir, '03_LIVE_UPDATE.md')),
    loadProjects(path.join(vaultDir, 'Projects')),
    runEfStatus(efPath),
    fetchLiveOpenPrs(),
  ]);

  const activeScope = configMd
    ? parseActiveScope(configMd)
    : { phase: '', name: '', status: 'unknown', tasks: [] };

  const prs = livePrs !== null ? livePrs : (liveUpdateMd ? parseOpenPrs(liveUpdateMd) : []);
  const rawRepos = efOutput ? parseEfStatus(efOutput) : [];

  const projectById = new Map(projects.map((p) => [p.projectId, p]));
  const repos = rawRepos.map((row) => {
    const project = projectById.get(row.repo) || null;
    return project ? { ...row, project } : row;
  });

  return {
    isGlobalPaused,
    activeScope,
    repos,
    prs,
    projects,
    prSource: livePrs !== null ? 'github' : 'vault',
    generatedAt: new Date().toISOString(),
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function validateSafeName(name) {
  if (!name || !/^[A-Za-z0-9._-]+$/.test(name)) {
    throw new Error(`Invalid repository name: ${name}`);
  }
  return name;
}

/**
 * Create the Mission Control HTTP server.
 */
export function createMissionControlServer(options = {}) {
  const vaultDir = options.vaultDir || DEFAULT_VAULT_DIR;
  const efPath = options.efPath || DEFAULT_EF_PATH;
  const distDir = options.distDir || path.resolve(process.cwd(), 'dist');
  const collector = options.collectData || (() => collectMissionControlData({ vaultDir, efPath }));

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const urlPath = (req.url || '/').split('?')[0];

    try {
      if (req.method === 'GET' && urlPath === '/api/health') {
        sendJson(res, 200, { ok: true, status: 'ok', timestamp: new Date().toISOString() });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/mission-control') {
        const data = await collector();
        sendJson(res, 200, data);
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/pause') {
        const body = await readJsonBody(req);
        const cmd = body.paused ? 'pause' : 'resume';
        const { stdout } = await execFileAsync('node', [efPath, cmd, '--all'], { timeout: 10000, windowsHide: true });
        sendJson(res, 200, { ok: true, paused: Boolean(body.paused), output: stdout.trim() });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/scope/status') {
        const body = await readJsonBody(req);
        const configPath = path.join(vaultDir, '04_CONFIG_AND_SCOPE.md');
        const current = await fs.readFile(configPath, 'utf8');
        const next = updateActiveScopeStatus(current, String(body.status || ''));
        await fs.writeFile(configPath, next, 'utf8');
        sendJson(res, 200, { ok: true, status: body.status });
        return;
      }

      const repoStatusMatch = urlPath.match(/^\/api\/repos\/([^/]+)\/status$/);
      if (req.method === 'POST' && repoStatusMatch) {
        const repo = validateSafeName(decodeURIComponent(repoStatusMatch[1]));
        const body = await readJsonBody(req);
        const cmd = body.status === 'paused' ? 'pause' : 'resume';
        const { stdout } = await execFileAsync('node', [efPath, cmd, '--project', repo], { timeout: 10000, windowsHide: true });
        sendJson(res, 200, { ok: true, repo, status: body.status, output: stdout.trim() });
        return;
      }

      const repoInboxMatch = urlPath.match(/^\/api\/repos\/([^/]+)\/inbox$/);
      if (req.method === 'POST' && repoInboxMatch) {
        const repo = validateSafeName(decodeURIComponent(repoInboxMatch[1]));
        const body = await readJsonBody(req);
        const text = String(body.text || '').trim();
        if (!text) {
          sendJson(res, 400, { error: 'TODO text is required' });
          return;
        }
        const { stdout } = await execFileAsync('node', [efPath, 'inbox', '--project', repo, text], { timeout: 10000, windowsHide: true });
        sendJson(res, 200, { ok: true, repo, output: stdout.trim() });
        return;
      }

      const repoTodoToggleMatch = urlPath.match(/^\/api\/repos\/([^/]+)\/todos\/toggle$/);
      if (req.method === 'POST' && repoTodoToggleMatch) {
        const repo = validateSafeName(decodeURIComponent(repoTodoToggleMatch[1]));
        const body = await readJsonBody(req);
        const notePath = path.join(vaultDir, 'Projects', `${repo}.md`);
        const current = await fs.readFile(notePath, 'utf8');
        const next = toggleTodoInMarkdown(current, Number(body.index), Boolean(body.done));
        await fs.writeFile(notePath, next, 'utf8');
        sendJson(res, 200, { ok: true, repo, index: body.index, done: Boolean(body.done) });
        return;
      }

      const repoLogMatch = urlPath.match(/^\/api\/repos\/([^/]+)\/log$/);
      if (req.method === 'POST' && repoLogMatch) {
        const repo = validateSafeName(decodeURIComponent(repoLogMatch[1]));
        const body = await readJsonBody(req);
        const text = String(body.text || '').trim();
        if (!text) {
          sendJson(res, 400, { error: 'Log text is required' });
          return;
        }
        const { stdout } = await execFileAsync('node', [efPath, 'log', '--project', repo, text], { timeout: 10000, windowsHide: true });
        sendJson(res, 200, { ok: true, repo, output: stdout.trim() });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/prs/ready') {
        const body = await readJsonBody(req);
        const repo = validateSafeName(String(body.repo || ''));
        const num = Number(body.number);
        if (!Number.isInteger(num) || num <= 0) {
          sendJson(res, 400, { error: 'Valid PR number required' });
          return;
        }
        const { stdout } = await execFileAsync('gh', ['pr', 'ready', String(num), '--repo', `${DEFAULT_OWNER}/${repo}`], { timeout: 15000, windowsHide: true });
        sendJson(res, 200, { ok: true, output: stdout.trim() });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/prs/merge') {
        const body = await readJsonBody(req);
        const repo = validateSafeName(String(body.repo || ''));
        const num = Number(body.number);
        if (!Number.isInteger(num) || num <= 0) {
          sendJson(res, 400, { error: 'Valid PR number required' });
          return;
        }
        const { stdout } = await execFileAsync('gh', ['pr', 'merge', String(num), '--repo', `${DEFAULT_OWNER}/${repo}`, '--merge', '--delete-branch'], { timeout: 20000, windowsHide: true });
        sendJson(res, 200, { ok: true, output: stdout.trim() });
        return;
      }

      // Serve built static app if dist/ exists (standalone local-first mode)
      if (req.method === 'GET' && !urlPath.startsWith('/api/')) {
        const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
        const candidate = path.resolve(distDir, rel);
        if (candidate.startsWith(distDir) && (await fileExists(candidate))) {
          const ext = path.extname(candidate);
          const content = await fs.readFile(candidate);
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          res.end(content);
          return;
        }
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  const server = createMissionControlServer();
  server.listen(DEFAULT_PORT, '127.0.0.1', () => {
    console.log(`Vault Mission Control listening on http://127.0.0.1:${DEFAULT_PORT}`);
  });
}
