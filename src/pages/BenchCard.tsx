import {useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Icon} from '@astryxdesign/core/Icon';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Table, pixel, proportional} from '@astryxdesign/core/Table';
import type {TableColumn} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {BarChart3, Cpu, MemoryStick} from 'lucide-react';

type BenchRow = {
  hardware: string;
  model: string;
  size: string;
  toks: number;
  ttft: number;
  vram: number;
};

const SAMPLE_DATA: BenchRow[] = [
  {hardware: 'RTX 4090 (24GB)', model: 'Qwen 2.5 7B', size: '7B', toks: 142, ttft: 180, vram: 5.2},
  {hardware: 'RTX 4090 (24GB)', model: 'Llama 3.1 8B', size: '8B', toks: 138, ttft: 195, vram: 5.8},
  {hardware: 'RTX 4090 (24GB)', model: 'Qwen 2.5 14B', size: '14B', toks: 78, ttft: 320, vram: 9.4},
  {hardware: 'RTX 3060 (12GB)', model: 'Qwen 2.5 7B', size: '7B', toks: 52, ttft: 420, vram: 5.2},
  {hardware: 'RTX 3060 (12GB)', model: 'Llama 3.1 8B', size: '8B', toks: 48, ttft: 450, vram: 5.8},
  {hardware: 'M2 MacBook Pro (16GB)', model: 'Qwen 2.5 7B', size: '7B', toks: 35, ttft: 680, vram: 5.2},
  {hardware: 'M2 MacBook Pro (16GB)', model: 'Phi-3 3.8B', size: '3B', toks: 58, ttft: 380, vram: 2.4},
  {hardware: 'CPU Only (i7-1265U)', model: 'Phi-3 3.8B', size: '3B', toks: 8, ttft: 2400, vram: 0},
];

type SizeFilter = 'all' | '1-3B' | '7-8B' | '14B+';

export default function BenchCard() {
  const [sizeFilter, setSizeFilter] = useState<SizeFilter>('all');

  const filtered = SAMPLE_DATA.filter(row => {
    if (sizeFilter === 'all') return true;
    if (sizeFilter === '1-3B') return row.size === '3B';
    if (sizeFilter === '7-8B') return row.size === '7B' || row.size === '8B';
    if (sizeFilter === '14B+') return row.size === '14B';
    return true;
  });

  const columns: TableColumn<BenchRow>[] = [
    {
      key: 'hardware',
      header: 'Hardware',
      width: proportional(3),
      renderCell: row => (
        <HStack gap={1} align="center">
          <Icon icon={Cpu} size="sm" />
          <Text weight="medium" maxLines={1}>{row.hardware}</Text>
        </HStack>
      ),
    },
    {
      key: 'model',
      header: 'Model',
      width: proportional(2),
      renderCell: row => <Text maxLines={1}>{row.model}</Text>,
    },
    {
      key: 'size',
      header: 'Size',
      width: pixel(60),
      renderCell: row => <Badge variant="neutral" label={row.size} />,
    },
    {
      key: 'toks',
      header: 'tok/s',
      width: pixel(70),
      align: 'end',
      renderCell: row => <Text weight="medium">{row.toks}</Text>,
    },
    {
      key: 'ttft',
      header: 'TTFT (ms)',
      width: pixel(80),
      align: 'end',
      renderCell: row => <Text>{row.ttft}</Text>,
    },
    {
      key: 'vram',
      header: 'VRAM (GB)',
      width: pixel(80),
      align: 'end',
      renderCell: row => (
        <HStack gap={1} align="center" justify="end">
          <Icon icon={MemoryStick} size="sm" />
          <Text>{row.vram}</Text>
        </HStack>
      ),
    },
  ];

  return (
    <VStack gap={4}>
        <HStack gap={2} align="center">
          <Heading level={1}>BenchCard</Heading>
          <Badge variant="info" label="Local AI Benchmark" />
        </HStack>
        <Text color="secondary">
          Standardized hardware × model compatibility matrix. Run{' '}
          <code>llm-bench</code> against your local Ollama to generate your own
          BenchCard.
        </Text>

        <HStack gap={2} align="center" justify="between" wrap="wrap">
          <SegmentedControl
            label="Filter by model size"
            value={sizeFilter}
            onChange={v => setSizeFilter(v as SizeFilter)}>
            <SegmentedControlItem value="all" label="All" />
            <SegmentedControlItem value="1-3B" label="1-3B" />
            <SegmentedControlItem value="7-8B" label="7-8B" />
            <SegmentedControlItem value="14B+" label="14B+" />
          </SegmentedControl>
          <Button
            variant="secondary"
            label="Run Benchmark"
            icon={<Icon icon={BarChart3} size="sm" />}
          />
        </HStack>

        <Card padding={2}>
          <Table
            columns={columns}
            data={filtered}
            idKey={row => `${row.hardware}-${row.model}`}
            hasHover
            density="balanced"
            textOverflow="truncate"
          />
        </Card>

        <Text size="sm" color="secondary">
          {filtered.length} results · Data from community BenchCards + local runs
        </Text>
      </VStack>
  );
}
