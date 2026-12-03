export interface ScopeTask {
  id: string;
  title: string;
  repos: string[];
  actions: string[];
}

export interface ActiveScope {
  phase: string;
  name: string;
  status: string;
  tasks: ScopeTask[];
}

export interface ProjectTodo {
  index: number;
  done: boolean;
  text: string;
}

export interface ProjectHandoff {
  currentState: string;
  activeBranch: string;
  immediateNextStep: string;
  blockers: string;
  verificationCommand: string;
}

export interface ProjectDetail {
  projectId: string;
  studio: string;
  repoUrl: string;
  status: string;
  scopeStatus: string;
  priority: string;
  primaryStack: string;
  defaultBranch: string;
  tags: string[];
  handoff: ProjectHandoff;
  todos: ProjectTodo[];
  worklog: string[];
}

export interface RepoRow extends Record<string, unknown> {
  repo: string;
  scope: string;
  inRun: boolean;
  tier: string;
  inbox: number;
  lastActivity: string;
  lastEntry: string;
  project?: ProjectDetail | null;
}

export interface PrLink {
  label: string;
  url: string;
}

export interface PrRow extends Record<string, unknown> {
  repo: string;
  number: number | null;
  pr: string;
  title: string;
  url: string | null;
  links: PrLink[];
  branch: string;
  scope: string;
  isDraft: boolean;
  isDependabot: boolean;
}

export interface MissionControlData {
  isGlobalPaused: boolean;
  activeScope: ActiveScope;
  repos: RepoRow[];
  prs: PrRow[];
  projects: ProjectDetail[];
  prSource: 'github' | 'vault';
  generatedAt: string;
}
