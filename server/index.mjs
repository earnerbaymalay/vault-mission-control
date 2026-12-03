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
  process.env.VAULT_DIR || 'C:\\Users\\Earn\\Desktop\\AI CLI WORK\\obsidian-vault';
export const DEFAULT_EF_PATH =
  process.env.EF_BIN_PATH || path.join(os.homedir(), 'AIBrain', 'earnflow', 'bin', 'ef.mjs');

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

function splitMarkdownTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  // Handle escaped pipes inside wikilinks like [[Projects/foo\|foo]]
  const placeholder = '__ESCAPED_PIPE__';
  const safe = trimmed.replace(/\\\|/g, placeholder);
  const parts = safe.split('|');
  if (parts.length < 3) return null;
  // Drop leading and trailing empty cells from outer pipes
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

    // Skip header row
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
        pr: prLabel,
        url: links[0]?.url || null,
        links,
        branch: stripBackticks(branchRaw),
        scope: scopeRaw.trim(),
      });
    }
  }

  return prs;
}

/**
 * Parse YAML frontmatter and AI Handoff Context from a Projects/*.md file.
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

  const fallbackId = filename ? path.basename(filename, path.extname(filename)) : '';

  return {
    projectId: frontmatter.project_id || fallbackId,
    studio: frontmatter.studio || '',
    repoUrl: frontmatter.repo_url || '',
    status: frontmatter.status || '',
    priority: frontmatter.priority || '',
    primaryStack: frontmatter.primary_stack || '',
    defaultBranch: frontmatter.default_branch || '',
    tags: Array.isArray(frontmatter.tags) ? frontmatter.tags : [],
    handoff,
  };
}

function extractRepoName(cell) {
  // Matches [[Projects/foo|foo]] or [[Projects/foo\|foo]] or [[foo]]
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
        lastEntry: lastEntry.trim(),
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

  const projects = await Promise.all(
    mdFiles.map(async (file) => {
      const content = await fs.readFile(path.join(projectsDir, file), 'utf8');
      return parseProjectMarkdown(content, file);
    })
  );

  return projects;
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

/**
 * Collect all Mission Control data from the vault and earnflow CLI.
 */
export async function collectMissionControlData({
  vaultDir = DEFAULT_VAULT_DIR,
  efPath = DEFAULT_EF_PATH,
} = {}) {
  const [configMd, liveUpdateMd, projects, efOutput] = await Promise.all([
    readOptionalFile(path.join(vaultDir, '04_CONFIG_AND_SCOPE.md')),
    readOptionalFile(path.join(vaultDir, '03_LIVE_UPDATE.md')),
    loadProjects(path.join(vaultDir, 'Projects')),
    runEfStatus(efPath),
  ]);

  const activeScope = configMd
    ? parseActiveScope(configMd)
    : { phase: '', name: '', status: 'unknown', tasks: [] };

  const prs = liveUpdateMd ? parseOpenPrs(liveUpdateMd) : [];
  const rawRepos = efOutput ? parseEfStatus(efOutput) : [];

  const projectById = new Map(projects.map((p) => [p.projectId, p]));
  const repos = rawRepos.map((row) => {
    const project = projectById.get(row.repo) || null;
    return project ? { ...row, project } : row;
  });

  return {
    activeScope,
    repos,
    prs,
    projects,
    generatedAt: new Date().toISOString(),
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

/**
 * Create the Mission Control HTTP server.
 */
export function createMissionControlServer(options = {}) {
  const collector = options.collectData || (() => collectMissionControlData(options));

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        status: 'ok',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/mission-control') {
      try {
        const data = await collector();
        sendJson(res, 200, data);
      } catch (err) {
        sendJson(res, 500, {
          error: 'Failed to load mission control data',
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  const server = createMissionControlServer();
  server.listen(DEFAULT_PORT, '127.0.0.1', () => {
    console.log(`Vault Mission Control API listening on http://127.0.0.1:${DEFAULT_PORT}`);
  });
}
