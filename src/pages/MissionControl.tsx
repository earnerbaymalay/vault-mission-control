import {useCallback, useEffect, useMemo, useState} from 'react';
import {RefreshCw, Search} from 'lucide-react';

import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Divider} from '@astryxdesign/core/Divider';
import {EmptyState} from '@astryxdesign/core/EmptyState';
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
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Table, pixel, proportional} from '@astryxdesign/core/Table';
import type {TableColumn} from '@astryxdesign/core/Table';
import {Heading, Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';

import type {
  MissionControlData,
  PrRow,
  RepoRow,
} from '../types/missionControl';

type ViewFilter = 'all' | 'repos' | 'prs';
type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'error';

function getScopeStatusVariant(status: string): BadgeVariant {
  switch (status.trim().toLowerCase()) {
    case 'active':
    case 'running':
    case 'in_progress':
      return 'success';
    case 'paused':
    case 'pending':
      return 'warning';
    case 'blocked':
    case 'error':
    case 'failed':
      return 'error';
    case 'done':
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
  return date.toLocaleString();
}

const REPO_COLUMNS: TableColumn<RepoRow>[] = [
  {
    key: 'repo',
    header: 'Repo',
    width: proportional(2),
    renderCell: row => (
      <Text weight="medium" maxLines={1}>
        {row.repo}
      </Text>
    ),
  },
  {
    key: 'scope',
    header: 'Scope',
    width: pixel(120),
    renderCell: row => (
      <Badge
        variant={row.scope ? 'info' : 'neutral'}
        label={row.scope || 'none'}
      />
    ),
  },
  {
    key: 'inRun',
    header: 'In Run',
    width: pixel(96),
    renderCell: row => (
      <Badge
        variant={row.inRun ? 'success' : 'neutral'}
        label={row.inRun ? 'Yes' : 'No'}
      />
    ),
  },
  {
    key: 'tier',
    header: 'Tier',
    width: pixel(96),
    renderCell: row => (
      <Text color="secondary" maxLines={1}>
        {row.tier || '—'}
      </Text>
    ),
  },
  {
    key: 'inbox',
    header: 'Inbox',
    width: pixel(80),
    align: 'end',
    renderCell: row => (
      <Text display="block" justify="end" hasTabularNumbers>
        {row.inbox}
      </Text>
    ),
  },
  {
    key: 'lastActivity',
    header: 'Last Activity',
    width: pixel(140),
    renderCell: row => (
      <Text color="secondary" maxLines={1}>
        {row.lastActivity || '—'}
      </Text>
    ),
  },
  {
    key: 'lastEntry',
    header: 'Last Entry',
    width: proportional(2),
    renderCell: row => (
      <Text color="secondary" maxLines={1}>
        {row.lastEntry || '—'}
      </Text>
    ),
  },
];

const PR_COLUMNS: TableColumn<PrRow>[] = [
  {
    key: 'repo',
    header: 'Repo',
    width: proportional(1),
    renderCell: row => (
      <Text weight="medium" maxLines={1}>
        {row.repo}
      </Text>
    ),
  },
  {
    key: 'pr',
    header: 'PR',
    width: proportional(2),
    renderCell: row =>
      row.url ? (
        <Link href={row.url} isExternalLink>
          {row.pr}
        </Link>
      ) : (
        <Text maxLines={1}>{row.pr}</Text>
      ),
  },
  {
    key: 'branch',
    header: 'Branch',
    width: proportional(2),
    renderCell: row => (
      <Text type="code" maxLines={1}>
        {row.branch}
      </Text>
    ),
  },
  {
    key: 'scope',
    header: 'Scope',
    width: pixel(140),
    renderCell: row => <Badge variant="info" label={row.scope || '—'} />,
  },
];

export default function MissionControl() {
  const [data, setData] = useState<MissionControlData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewFilter>('all');
  const [query, setQuery] = useState('');

  const loadMissionControl = useCallback(async (isManualRefresh: boolean) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const response = await fetch('/api/mission-control');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      const payload = (await response.json()) as MissionControlData;
      setData(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load mission control data.',
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadMissionControl(false);
  }, [loadMissionControl]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredRepos = useMemo(() => {
    const repos = data?.repos ?? [];
    if (!normalizedQuery) return repos;
    return repos.filter(
      row =>
        row.repo.toLowerCase().includes(normalizedQuery) ||
        row.scope.toLowerCase().includes(normalizedQuery) ||
        row.lastEntry.toLowerCase().includes(normalizedQuery),
    );
  }, [data?.repos, normalizedQuery]);

  const filteredPrs = useMemo(() => {
    const prs = data?.prs ?? [];
    if (!normalizedQuery) return prs;
    return prs.filter(
      row =>
        row.repo.toLowerCase().includes(normalizedQuery) ||
        row.pr.toLowerCase().includes(normalizedQuery) ||
        row.branch.toLowerCase().includes(normalizedQuery) ||
        row.scope.toLowerCase().includes(normalizedQuery),
    );
  }, [data?.prs, normalizedQuery]);

  const showRepos = view === 'all' || view === 'repos';
  const showPrs = view === 'all' || view === 'prs';

  return (
    <Layout
      height="fill"
      contentWidth={1080}
      content={
        <LayoutContent role="main" padding={0}>
          <VStack padding={4} gap={6}>
            <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
              <StackItem size="fill">
                <VStack gap={1}>
                  <Heading level={1}>Vault Mission Control</Heading>
                  <Text type="supporting" color="secondary">
                    {data?.generatedAt
                      ? `Updated ${formatTimestamp(data.generatedAt)}`
                      : 'Observability for active scope, repo status, and open PRs'}
                  </Text>
                </VStack>
              </StackItem>
              <Button
                label="Refresh"
                variant="secondary"
                icon={<Icon icon={RefreshCw} size="sm" />}
                isLoading={isRefreshing}
                onClick={() => void loadMissionControl(true)}
              />
            </HStack>

            {error && (
              <Banner
                status="error"
                title="Failed to load mission control"
                description={error}
                endContent={
                  <Button
                    label="Retry"
                    variant="secondary"
                    size="sm"
                    onClick={() => void loadMissionControl(true)}
                  />
                }
              />
            )}

            {isLoading && !data ? (
              <VStack padding={8} hAlign="center" gap={3}>
                <Spinner size="lg" label="Loading mission control..." />
              </VStack>
            ) : data ? (
              <>
                <Card variant="default">
                  <VStack gap={4}>
                    <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
                      <VStack gap={1}>
                        <Text type="label" color="secondary">
                          {data.activeScope.phase
                            ? `Phase ${data.activeScope.phase}`
                            : 'Active Scope'}
                        </Text>
                        <Heading level={2}>
                          {data.activeScope.name || 'No active scope'}
                        </Heading>
                      </VStack>
                      <Badge
                        variant={getScopeStatusVariant(data.activeScope.status)}
                        label={data.activeScope.status || 'unknown'}
                      />
                    </HStack>

                    <MetadataList columns="multi" orientation="horizontal">
                      <MetadataListItem label="Phase">
                        {data.activeScope.phase || '—'}
                      </MetadataListItem>
                      <MetadataListItem label="Tasks">
                        {data.activeScope.tasks.length}
                      </MetadataListItem>
                      <MetadataListItem label="Repos">
                        {data.repos.length}
                      </MetadataListItem>
                      <MetadataListItem label="Open PRs">
                        {data.prs.length}
                      </MetadataListItem>
                    </MetadataList>

                    {data.activeScope.tasks.length > 0 && (
                      <>
                        <Divider variant="subtle" />
                        <VStack gap={2}>
                          <Text type="label" weight="semibold">
                            Scope Tasks
                          </Text>
                          {data.activeScope.tasks.map((task, index) => (
                            <HStack
                              key={task.id || `task-${index}`}
                              gap={2}
                              vAlign="center"
                              wrap="wrap">
                              <Badge
                                variant="info"
                                label={task.id || `T${index + 1}`}
                              />
                              <Text weight="medium">{task.title}</Text>
                              {task.repos.length > 0 && (
                                <Text type="supporting" color="secondary">
                                  ({task.repos.join(', ')})
                                </Text>
                              )}
                            </HStack>
                          ))}
                        </VStack>
                      </>
                    )}
                  </VStack>
                </Card>

                <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
                  <SegmentedControl
                    label="Filter mission control view"
                    value={view}
                    onChange={next => setView(next as ViewFilter)}>
                    <SegmentedControlItem value="all" label="All" />
                    <SegmentedControlItem value="repos" label="Repos" />
                    <SegmentedControlItem value="prs" label="Open PRs" />
                  </SegmentedControl>
                  <VStack width={280}>
                    <TextInput
                      label="Filter by repo, branch, or scope"
                      isLabelHidden
                      placeholder="Filter repos or PRs..."
                      value={query}
                      onChange={setQuery}
                      hasClear
                      startIcon={<Icon icon={Search} size="sm" color="secondary" />}
                    />
                  </VStack>
                </HStack>

                {showRepos && (
                  <VStack gap={3}>
                    <HStack gap={2} vAlign="center">
                      <Heading level={2}>Repo Status</Heading>
                      <Badge
                        variant="neutral"
                        label={`${filteredRepos.length}`}
                      />
                    </HStack>
                    <Table
                      data={filteredRepos}
                      columns={REPO_COLUMNS}
                      idKey="repo"
                      hasHover
                      dividers="rows"
                      emptyState={
                        <EmptyState
                          title="No repositories"
                          description="No repositories match the current filter."
                          isCompact
                        />
                      }
                    />
                  </VStack>
                )}

                {showPrs && (
                  <VStack gap={3}>
                    <HStack gap={2} vAlign="center">
                      <Heading level={2}>Open Draft PRs</Heading>
                      <Badge
                        variant="neutral"
                        label={`${filteredPrs.length}`}
                      />
                    </HStack>
                    <Table
                      data={filteredPrs}
                      columns={PR_COLUMNS}
                      idKey={row => `${row.repo}-${row.branch}-${row.pr}`}
                      hasHover
                      dividers="rows"
                      emptyState={
                        <EmptyState
                          title="No open PRs"
                          description="No open draft PRs match the current filter."
                          isCompact
                        />
                      }
                    />
                  </VStack>
                )}
              </>
            ) : null}
          </VStack>
        </LayoutContent>
      }
    />
  );
}
