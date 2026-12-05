import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  Camera,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Lock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Wifi,
} from 'lucide-react';

import {AppShell} from '@astryxdesign/core/AppShell';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Divider} from '@astryxdesign/core/Divider';
import {Drawer, DrawerHeader} from '@astryxdesign/core/Drawer';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Grid} from '@astryxdesign/core/Grid';
import {Icon} from '@astryxdesign/core/Icon';
import {
  HStack,
  Layout,
  LayoutContent,
  StackItem,
  VStack,
} from '@astryxdesign/core/Layout';
import {Link} from '@astryxdesign/core/Link';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Section} from '@astryxdesign/core/Section';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import {Selector} from '@astryxdesign/core/Selector';
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
} from '@astryxdesign/core/SideNav';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Switch} from '@astryxdesign/core/Switch';
import {Table, pixel, proportional} from '@astryxdesign/core/Table';
import type {TableColumn} from '@astryxdesign/core/Table';
import {Heading, Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useToast} from '@astryxdesign/core/Toast';
import {TopNav, TopNavHeading} from '@astryxdesign/core/TopNav';

import type {
  MissionControlData,
  PrRow,
  RepoRow,
} from '../types/missionControl';
import BenchCard from './BenchCard';
import DeadDrop from './DeadDrop';
import ProofOfRig from './ProofOfRig';
import RoomGuard from './RoomGuard';
import SignalProof from './SignalProof';

type NavSection =
  | 'overview'
  | 'repos'
  | 'prs'
  | 'proof-of-rig'
  | 'dead-drop'
  | 'bench-card'
  | 'signal-proof'
  | 'room-guard';
type RepoFilter = 'all' | 'inRun' | 'inbox' | 'paused';
type PrFilter = 'feature' | 'all';
type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'error';

function getStatusVariant(status: string): BadgeVariant {
  switch (status.trim().toLowerCase()) {
    case 'active':
    case 'running':
    case 'in_progress':
      return 'success';
    case 'paused':
    case 'pending':
    case 'ready':
      return 'warning';
    case 'blocked':
    case 'error':
    case 'failed':
      return 'error';
    case 'done':
    case 'complete':
    case 'completed':
      return 'info';
    default:
      return 'neutral';
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as T & {error?: string};
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status})`);
  }
  return payload;
}

export default function MissionControl() {
  const showToast = useToast();
  const [data, setData] = useState<MissionControlData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [navSection, setNavSection] = useState<NavSection>('overview');
  const [repoFilter, setRepoFilter] = useState<RepoFilter>('all');
  const [prFilter, setPrFilter] = useState<PrFilter>('feature');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedRepoName, setSelectedRepoName] = useState<string | null>(null);
  const [newTodoText, setNewTodoText] = useState('');
  const [newLogText, setNewLogText] = useState('');

  const loadData = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);
    try {
      const response = await fetch('/api/mission-control');
      if (!response.ok) {
        throw new Error(`API returned ${response.status} ${response.statusText}`);
      }
      const json = (await response.json()) as MissionControlData;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(true);
  }, [loadData]);

  const runAction = useCallback(
    async (label: string, fn: () => Promise<void>) => {
      setIsBusy(true);
      try {
        await fn();
        showToast({body: label, type: 'info'});
        await loadData(false);
      } catch (err) {
        showToast({
          body: err instanceof Error ? err.message : String(err),
          type: 'error',
        });
      } finally {
        setIsBusy(false);
      }
    },
    [loadData, showToast],
  );

  const selectedRepo = useMemo(() => {
    if (!data || !selectedRepoName) return null;
    return data.repos.find(r => r.repo === selectedRepoName) || null;
  }, [data, selectedRepoName]);

  const filteredRepos = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.repos.filter(row => {
      if (repoFilter === 'inRun' && !row.inRun) return false;
      if (repoFilter === 'inbox' && row.inbox <= 0) return false;
      if (repoFilter === 'paused' && row.project?.scopeStatus !== 'paused') {
        return false;
      }
      if (!q) return true;
      return (
        row.repo.toLowerCase().includes(q) ||
        row.scope.toLowerCase().includes(q) ||
        row.lastEntry.toLowerCase().includes(q)
      );
    });
  }, [data, repoFilter, searchQuery]);

  const filteredPrs = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.prs.filter(row => {
      if (prFilter === 'feature' && row.isDependabot) return false;
      if (!q) return true;
      return (
        row.repo.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        row.pr.toLowerCase().includes(q)
      );
    });
  }, [data, prFilter, searchQuery]);

  const totalInbox = useMemo(
    () => (data ? data.repos.reduce((sum, r) => sum + r.inbox, 0) : 0),
    [data],
  );
  const featurePrCount = useMemo(
    () => (data ? data.prs.filter(p => !p.isDependabot).length : 0),
    [data],
  );
  const dependabotPrCount = useMemo(
    () => (data ? data.prs.filter(p => p.isDependabot).length : 0),
    [data],
  );

  const repoColumns: TableColumn<RepoRow>[] = useMemo(
    () => [
      {
        key: 'repo',
        header: 'Repository',
        width: proportional(3),
        renderCell: row => (
          <HStack gap={2} align="center">
            <Text weight="medium" maxLines={1}>
              {row.repo}
            </Text>
            {row.project?.scopeStatus === 'paused' && (
              <Badge variant="warning" label="paused" />
            )}
          </HStack>
        ),
      },
      {
        key: 'inRun',
        header: 'Run',
        width: pixel(72),
        renderCell: row => (
          <Badge
            variant={row.inRun ? 'success' : 'neutral'}
            label={row.inRun ? 'Yes' : 'No'}
          />
        ),
      },
      {
        key: 'inbox',
        header: 'TODO',
        width: pixel(68),
        align: 'end',
        renderCell: row => (
          <Badge
            variant={row.inbox > 0 ? 'info' : 'neutral'}
            label={String(row.inbox)}
          />
        ),
      },
      {
        key: 'lastActivity',
        header: 'Activity',
        width: pixel(136),
        renderCell: row => (
          <Text color="secondary" maxLines={1}>
            {row.lastActivity || '—'}
          </Text>
        ),
      },
      {
        key: 'actions',
        header: 'Control',
        width: pixel(96),
        align: 'end',
        renderCell: row => (
          <Button
            size="sm"
            variant="secondary"
            label="Control"
            onClick={() => setSelectedRepoName(row.repo)}
          />
        ),
      },
    ],
    [],
  );

  const prColumns: TableColumn<PrRow>[] = useMemo(
    () => [
      {
        key: 'repo',
        header: 'Repository',
        width: proportional(2),
        renderCell: row => (
          <Text weight="medium" maxLines={1}>
            {row.repo}
          </Text>
        ),
      },
      {
        key: 'pr',
        header: 'PR',
        width: pixel(72),
        renderCell: row =>
          row.url ? (
            <Link href={row.url} isExternalLink>
              {row.pr}
            </Link>
          ) : (
            <Text>{row.pr}</Text>
          ),
      },
      {
        key: 'state',
        header: 'State',
        width: pixel(84),
        renderCell: row => (
          <Badge
            variant={row.isDraft ? 'warning' : 'success'}
            label={row.isDraft ? 'Draft' : 'Ready'}
          />
        ),
      },
      {
        key: 'title',
        header: 'Title',
        width: proportional(3),
        renderCell: row => (
          <Text color="secondary" maxLines={1}>
            {row.title || row.scope}
          </Text>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        width: pixel(156),
        align: 'end',
        renderCell: row => (
          <HStack gap={1} justify="end">
            {row.isDraft && row.number !== null && (
              <Button
                size="sm"
                variant="secondary"
                label="Ready"
                isDisabled={isBusy}
                onClick={() =>
                  void runAction(
                    `Marked ${row.repo}#${row.number} ready`,
                    async () => {
                      await postJson('/api/prs/ready', {
                        repo: row.repo,
                        number: row.number,
                      });
                    },
                  )
                }
              />
            )}
            {row.number !== null && (
              <Button
                size="sm"
                variant="primary"
                label="Merge"
                isDisabled={isBusy}
                onClick={() =>
                  void runAction(
                    `Merged ${row.repo}#${row.number}`,
                    async () => {
                      await postJson('/api/prs/merge', {
                        repo: row.repo,
                        number: row.number,
                      });
                    },
                  )
                }
              />
            )}
          </HStack>
        ),
      },
    ],
    [isBusy, runAction],
  );

  const topNav = (
    <TopNav
      heading={
        <TopNavHeading
          heading="Vault Mission Control"
          superheading="Palexus · Local"
          headerEndContent={
            data ? (
              <Badge
                variant={data.isGlobalPaused ? 'error' : 'success'}
                label={data.isGlobalPaused ? 'GLOBAL PAUSE' : 'ONLINE'}
              />
            ) : undefined
          }
        />
      }
      endContent={
        <HStack gap={3} align="center">
          {data && (
            <Switch
              label="Global PAUSE"
              value={data.isGlobalPaused}
              isDisabled={isBusy}
              onChange={checked =>
                void runAction(
                  checked ? 'Global PAUSE enabled' : 'Global PAUSE cleared',
                  async () => {
                    await postJson('/api/pause', {paused: checked});
                  },
                )
              }
            />
          )}
          {data && (
            <Text color="secondary" size="sm">
              {formatTimestamp(data.generatedAt)}
            </Text>
          )}
          <Button
            variant="secondary"
            size="sm"
            label={isRefreshing ? 'Refreshing…' : 'Refresh'}
            icon={<Icon icon={RefreshCw} size="sm" />}
            isDisabled={isRefreshing}
            onClick={() => void loadData(false)}
          />
        </HStack>
      }
    />
  );

  const sideNav = (
    <SideNav
      collapsible
      header={
        <SideNavHeading
          heading="Earnflow"
          subheading="Obsidian Governance"
          icon={<Icon icon={SlidersHorizontal} size="md" />}
        />
      }>
      <SideNavSection title="Views">
        <SideNavItem
          label="Overview"
          icon={<Icon icon={LayoutDashboard} size="sm" />}
          isSelected={navSection === 'overview'}
          onClick={() => setNavSection('overview')}
        />
        <SideNavItem
          label="Repositories"
          icon={<Icon icon={FolderGit2} size="sm" />}
          isSelected={navSection === 'repos'}
          endContent={
            data ? (
              <Badge variant="neutral" label={String(data.repos.length)} />
            ) : undefined
          }
          onClick={() => setNavSection('repos')}
        />
        <SideNavItem
          label="Pull Requests"
          icon={<Icon icon={GitPullRequest} size="sm" />}
          isSelected={navSection === 'prs'}
          endContent={
            data ? (
              <Badge
                variant={featurePrCount > 0 ? 'info' : 'neutral'}
                label={String(data.prs.length)}
              />
            ) : undefined
          }
          onClick={() => setNavSection('prs')}
        />
      </SideNavSection>

      <SideNavSection title="Phase 6 Suite">
        <SideNavItem
          label="ProofOfRig"
          icon={<Icon icon={ShieldCheck} size="sm" />}
          isSelected={navSection === 'proof-of-rig'}
          onClick={() => setNavSection('proof-of-rig')}
        />
        <SideNavItem
          label="DeadDrop"
          icon={<Icon icon={Lock} size="sm" />}
          isSelected={navSection === 'dead-drop'}
          onClick={() => setNavSection('dead-drop')}
        />
        <SideNavItem
          label="BenchCard"
          icon={<Icon icon={BarChart3} size="sm" />}
          isSelected={navSection === 'bench-card'}
          onClick={() => setNavSection('bench-card')}
        />
        <SideNavItem
          label="SignalProof"
          icon={<Icon icon={Wifi} size="sm" />}
          isSelected={navSection === 'signal-proof'}
          onClick={() => setNavSection('signal-proof')}
        />
        <SideNavItem
          label="RoomGuard"
          icon={<Icon icon={Camera} size="sm" />}
          isSelected={navSection === 'room-guard'}
          onClick={() => setNavSection('room-guard')}
        />
      </SideNavSection>

      {data && (
        <SideNavSection title="Scope Control">
          <VStack gap={3} padding={2}>
            <Selector
              label="Active Scope Status"
              value={data.activeScope.status}
              isDisabled={isBusy}
              options={[
                {value: 'ready', label: 'ready'},
                {value: 'in_progress', label: 'in_progress'},
                {value: 'paused', label: 'paused'},
                {value: 'complete', label: 'complete'},
              ]}
              onChange={val => {
                if (!val) return;
                void runAction(`Scope status set to ${val}`, async () => {
                  await postJson('/api/scope/status', {status: val});
                });
              }}
            />
          </VStack>
        </SideNavSection>
      )}
    </SideNav>
  );

  const banner = data?.isGlobalPaused ? (
    <Banner
      status="warning"
      container="section"
      title="Global PAUSE active — all agent edits and commits are blocked across AI CLI WORK."
      endContent={
        <Button
          size="sm"
          variant="primary"
          label="Resume All"
          isDisabled={isBusy}
          onClick={() =>
            void runAction('Global PAUSE cleared', async () => {
              await postJson('/api/pause', {paused: false});
            })
          }
        />
      }
    />
  ) : undefined;

  return (
    <AppShell
      variant="elevated"
      height="fill"
      contentPadding={4}
      topNav={topNav}
      sideNav={sideNav}
      banner={banner}>
      <Layout>
        <LayoutContent>
          <VStack gap={4}>
            {error && (
              <Banner
                status="error"
                title={error}
                endContent={
                  <Button
                    size="sm"
                    variant="secondary"
                    label="Retry"
                    onClick={() => void loadData(true)}
                  />
                }
              />
            )}

            {navSection === 'proof-of-rig' ? (
              <ProofOfRig />
            ) : navSection === 'dead-drop' ? (
              <DeadDrop />
            ) : navSection === 'bench-card' ? (
              <BenchCard />
            ) : navSection === 'signal-proof' ? (
              <SignalProof />
            ) : navSection === 'room-guard' ? (
              <RoomGuard />
            ) : isLoading && !data ? (
              <Card padding={6}>
                <HStack gap={3} align="center" justify="center">
                  <Spinner />
                  <Text color="secondary">
                    Loading Obsidian vault & earnflow…
                  </Text>
                </HStack>
              </Card>
            ) : data ? (
              <>
                <Grid columns={{minWidth: 190}} gap={3}>
                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text size="sm" color="secondary">
                        Active Phase
                      </Text>
                      <HStack gap={2} align="center" justify="between">
                        <Heading level={3}>
                          {data.activeScope.phase || 'None'}
                        </Heading>
                        <Badge
                          variant={getStatusVariant(data.activeScope.status)}
                          label={data.activeScope.status}
                        />
                      </HStack>
                      <Text size="sm" color="secondary" maxLines={1}>
                        {data.activeScope.name}
                      </Text>
                    </VStack>
                  </Card>

                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text size="sm" color="secondary">
                        Repositories
                      </Text>
                      <Heading level={3}>{data.repos.length}</Heading>
                      <Text size="sm" color="secondary">
                        {data.repos.filter(r => r.inRun).length} in current run
                      </Text>
                    </VStack>
                  </Card>

                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text size="sm" color="secondary">
                        Open Inbox TODOs
                      </Text>
                      <Heading level={3}>{totalInbox}</Heading>
                      <Text size="sm" color="secondary">
                        Select Control on any repo
                      </Text>
                    </VStack>
                  </Card>

                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text size="sm" color="secondary">
                        Open GitHub PRs
                      </Text>
                      <Heading level={3}>{featurePrCount}</Heading>
                      <Text size="sm" color="secondary">
                        + {dependabotPrCount} Dependabot ({data.prSource})
                      </Text>
                    </VStack>
                  </Card>
                </Grid>

                {navSection === 'overview' &&
                  data.activeScope.tasks.length > 0 && (
                    <Section padding={4}>
                      <VStack gap={3}>
                        <VStack gap={0.5}>
                          <Heading level={2}>Active Scope Tasks</Heading>
                          <Text size="sm" color="secondary">
                            {data.activeScope.phase} — {data.activeScope.name}
                          </Text>
                        </VStack>
                        <VStack gap={2}>
                          {data.activeScope.tasks.map(task => (
                            <HStack
                              key={task.id || task.title}
                              gap={2}
                              align="center"
                              justify="between">
                              <HStack gap={2} align="center">
                                <Badge
                                  variant="info"
                                  label={task.id || 'TASK'}
                                />
                                <Text weight="medium">{task.title}</Text>
                              </HStack>
                              <HStack gap={1}>
                                {task.repos.map(r => (
                                  <Button
                                    key={r}
                                    size="sm"
                                    variant="secondary"
                                    label={r}
                                    onClick={() => setSelectedRepoName(r)}
                                  />
                                ))}
                              </HStack>
                            </HStack>
                          ))}
                        </VStack>
                      </VStack>
                    </Section>
                  )}

                <HStack gap={3} align="center" justify="between" wrap="wrap">
                  <StackItem size="fill">
                    <TextInput
                      label="Search repositories or PRs"
                      isLabelHidden
                      placeholder="Filter by repo, title, or log entry…"
                      value={searchQuery}
                      onChange={setSearchQuery}
                      startIcon="search"
                    />
                  </StackItem>
                  {navSection !== 'prs' && (
                    <SegmentedControl
                      label="Filter repositories"
                      value={repoFilter}
                      onChange={v => setRepoFilter(v as RepoFilter)}>
                      <SegmentedControlItem value="all" label="All" />
                      <SegmentedControlItem value="inRun" label="In Run" />
                      <SegmentedControlItem value="inbox" label="Has TODOs" />
                      <SegmentedControlItem value="paused" label="Paused" />
                    </SegmentedControl>
                  )}
                </HStack>

                {(navSection === 'overview' || navSection === 'repos') && (
                  <Section padding={4}>
                    <VStack gap={3}>
                      <VStack gap={0.5}>
                        <Heading level={2}>Repositories</Heading>
                        <Text size="sm" color="secondary">
                          Click Control on any repo to toggle pause, manage
                          TODOs, or log work
                        </Text>
                      </VStack>
                      {filteredRepos.length === 0 ? (
                        <EmptyState
                          title="No matching repositories"
                          description="Adjust your filter or search query."
                        />
                      ) : (
                        <Table
                          columns={repoColumns}
                          data={filteredRepos}
                          idKey="repo"
                          hasHover
                          density="balanced"
                          textOverflow="truncate"
                        />
                      )}
                    </VStack>
                  </Section>
                )}

                {(navSection === 'overview' || navSection === 'prs') && (
                  <Section padding={4}>
                    <VStack gap={3}>
                      <HStack gap={2} align="center" justify="between" wrap="wrap">
                        <VStack gap={0.5}>
                          <Heading level={2}>Open Pull Requests</Heading>
                          <Text size="sm" color="secondary">
                            Live GitHub PRs across earnerbaymalay
                          </Text>
                        </VStack>
                        <SegmentedControl
                          label="Filter pull requests"
                          value={prFilter}
                          onChange={v => setPrFilter(v as PrFilter)}>
                          <SegmentedControlItem
                            value="feature"
                            label="Feature PRs"
                          />
                          <SegmentedControlItem
                            value="all"
                            label="All incl. Dependabot"
                          />
                        </SegmentedControl>
                      </HStack>
                      {filteredPrs.length === 0 ? (
                        <EmptyState
                          title="No open pull requests"
                          description="All feature Draft PRs are merged."
                        />
                      ) : (
                        <Table
                          columns={prColumns}
                          data={filteredPrs}
                          idKey={row => `${row.repo}-${row.pr}`}
                          hasHover
                          density="balanced"
                          textOverflow="truncate"
                        />
                      )}
                    </VStack>
                  </Section>
                )}
              </>
            ) : null}
          </VStack>
        </LayoutContent>
      </Layout>

      <Drawer
        isOpen={selectedRepo !== null}
        onOpenChange={open => {
          if (!open) {
            setSelectedRepoName(null);
            setNewTodoText('');
            setNewLogText('');
          }
        }}
        label={selectedRepo ? `${selectedRepo.repo} controls` : 'Repo controls'}
        width={480}>
        {selectedRepo && (
          <Layout>
            <DrawerHeader title={selectedRepo.repo} />
            <LayoutContent>
              <VStack gap={4}>
                <Card padding={3}>
                  <HStack align="center" justify="between">
                    <VStack gap={0.5}>
                      <Text weight="medium">Repo Pause Lock</Text>
                      <Text size="sm" color="secondary">
                        Sets scope_status in Projects/{selectedRepo.repo}.md
                      </Text>
                    </VStack>
                    <HStack gap={2} align="center">
                      <Switch
                        label="Paused"
                        value={selectedRepo.project?.scopeStatus === 'paused'}
                        isDisabled={isBusy}
                        onChange={checked =>
                          void runAction(
                            `${selectedRepo.repo} ${checked ? 'paused' : 'resumed'}`,
                            async () => {
                              await postJson(
                                `/api/repos/${encodeURIComponent(selectedRepo.repo)}/status`,
                                {status: checked ? 'paused' : 'active'},
                              );
                            },
                          )
                        }
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        label="Close"
                        onClick={() => {
                          setSelectedRepoName(null);
                          setNewTodoText('');
                          setNewLogText('');
                        }}
                      />
                    </HStack>
                  </HStack>
                </Card>

                {selectedRepo.project && (
                  <MetadataList>
                    <MetadataListItem label="Branch">
                      <Text type="code">
                        {selectedRepo.project.handoff.activeBranch || '—'}
                      </Text>
                    </MetadataListItem>
                    <MetadataListItem label="Next Step">
                      <Text>
                        {selectedRepo.project.handoff.immediateNextStep || '—'}
                      </Text>
                    </MetadataListItem>
                    <MetadataListItem label="Verify">
                      <Text type="code">
                        {selectedRepo.project.handoff.verificationCommand || '—'}
                      </Text>
                    </MetadataListItem>
                  </MetadataList>
                )}

                <Divider />

                <Section padding={2}>
                  <VStack gap={2}>
                    <Heading level={3}>Active TODOs (Inbox)</Heading>
                    {(selectedRepo.project?.todos ?? []).length === 0 ? (
                      <Text size="sm" color="secondary">
                        No TODOs in Projects/{selectedRepo.repo}.md
                      </Text>
                    ) : (
                      selectedRepo.project?.todos.map(todo => (
                        <Switch
                          key={todo.index}
                          label={todo.text}
                          value={todo.done}
                          size="sm"
                          isDisabled={isBusy}
                          onChange={checked =>
                            void runAction('Updated TODO', async () => {
                              await postJson(
                                `/api/repos/${encodeURIComponent(selectedRepo.repo)}/todos/toggle`,
                                {index: todo.index, done: checked},
                              );
                            })
                          }
                        />
                      ))
                    )}

                    <HStack gap={2} align="end">
                      <StackItem size="fill">
                        <TextInput
                          label="Queue new instruction (ef inbox)"
                          placeholder="Add instruction to Active TODOs…"
                          value={newTodoText}
                          onChange={setNewTodoText}
                        />
                      </StackItem>
                      <Button
                        variant="primary"
                        label="Add TODO"
                        isDisabled={isBusy || !newTodoText.trim()}
                        onClick={() =>
                          void runAction(
                            `Queued TODO for ${selectedRepo.repo}`,
                            async () => {
                              await postJson(
                                `/api/repos/${encodeURIComponent(selectedRepo.repo)}/inbox`,
                                {text: newTodoText.trim()},
                              );
                              setNewTodoText('');
                            },
                          )
                        }
                      />
                    </HStack>
                  </VStack>
                </Section>

                <Divider />

                <Section padding={2}>
                  <VStack gap={2}>
                    <Heading level={3}>Worklog</Heading>
                    <HStack gap={2} align="end">
                      <StackItem size="fill">
                        <TextInput
                          label="Append worklog note (ef log)"
                          placeholder="Log a note…"
                          value={newLogText}
                          onChange={setNewLogText}
                        />
                      </StackItem>
                      <Button
                        variant="secondary"
                        label="Log"
                        isDisabled={isBusy || !newLogText.trim()}
                        onClick={() =>
                          void runAction(
                            `Logged note for ${selectedRepo.repo}`,
                            async () => {
                              await postJson(
                                `/api/repos/${encodeURIComponent(selectedRepo.repo)}/log`,
                                {text: newLogText.trim()},
                              );
                              setNewLogText('');
                            },
                          )
                        }
                      />
                    </HStack>
                    {(selectedRepo.project?.worklog ?? []).map((entry, idx) => (
                      <Text key={idx} size="sm" color="secondary">
                        {entry}
                      </Text>
                    ))}
                  </VStack>
                </Section>
              </VStack>
            </LayoutContent>
          </Layout>
        )}
      </Drawer>
    </AppShell>
  );
}
