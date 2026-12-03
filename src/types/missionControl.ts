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

export interface RepoRow extends Record<string, unknown> {
  repo: string;
  scope: string;
  inRun: boolean;
  tier: string;
  inbox: number;
  lastActivity: string;
  lastEntry: string;
}

export interface PrLink {
  label: string;
  url: string;
}

export interface PrRow extends Record<string, unknown> {
  repo: string;
  pr: string;
  url: string | null;
  links: PrLink[];
  branch: string;
  scope: string;
}

export interface MissionControlData {
  activeScope: ActiveScope;
  repos: RepoRow[];
  prs: PrRow[];
  generatedAt: string;
}
