import {useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Icon} from '@astryxdesign/core/Icon';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Table, pixel, proportional} from '@astryxdesign/core/Table';
import type {TableColumn} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {Network} from 'lucide-react';

type Device = {
  ip: string;
  hostname: string;
  vendor: string;
  mac: string;
  ports: number[];
};

const SAMPLE_DEVICES: Device[] = [
  {ip: '192.168.1.1', hostname: 'router.local', vendor: 'TP-Link', mac: 'AA:BB:CC:DD:EE:FF', ports: [80, 443, 8080]},
  {ip: '192.168.1.10', hostname: 'desktop-pc', vendor: 'Intel', mac: '11:22:33:44:55:66', ports: [22, 3389, 445]},
  {ip: '192.168.1.15', hostname: 'pixel-7', vendor: 'Google', mac: '77:88:99:AA:BB:CC', ports: [5555]},
  {ip: '192.168.1.20', hostname: 'nas.local', vendor: 'Synology', mac: 'DD:EE:FF:00:11:22', ports: [22, 80, 443, 5000, 5001]},
  {ip: '192.168.1.25', hostname: 'printer', vendor: 'HP', mac: '33:44:55:66:77:88', ports: [80, 443, 631, 9100]},
];

export default function SignalProof() {
  const [isScanning, setIsScanning] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [scanned, setScanned] = useState(false);

  const runScan = () => {
    setIsScanning(true);
    setTimeout(() => {
      setDevices(SAMPLE_DEVICES);
      setScanned(true);
      setIsScanning(false);
    }, 1500);
  };

  const columns: TableColumn<Device>[] = [
    {
      key: 'ip',
      header: 'IP Address',
      width: pixel(120),
      renderCell: row => <Text weight="medium">{row.ip}</Text>,
    },
    {
      key: 'hostname',
      header: 'Hostname',
      width: proportional(2),
      renderCell: row => <Text maxLines={1}>{row.hostname}</Text>,
    },
    {
      key: 'vendor',
      header: 'Vendor',
      width: proportional(1.5),
      renderCell: row => <Text maxLines={1}>{row.vendor}</Text>,
    },
    {
      key: 'mac',
      header: 'MAC',
      width: pixel(140),
      renderCell: row => <Text size="sm" color="secondary">{row.mac}</Text>,
    },
    {
      key: 'ports',
      header: 'Open Ports',
      width: proportional(2),
      renderCell: row => (
        <HStack gap={1} wrap="wrap">
          {row.ports.map(p => (
            <Badge key={p} variant="neutral" label={String(p)} />
          ))}
        </HStack>
      ),
    },
  ];

  return (
    <VStack gap={4}>
        <HStack gap={2} align="center">
          <Heading level={1}>SignalProof</Heading>
          <Badge variant="info" label="LAN Network Scanner" />
        </HStack>
        <Text color="secondary">
          All-in-one local network probe: device discovery, port scan, Wi-Fi
          channel analysis, and network health grade. Zero telemetry, runs
          entirely in-browser.
        </Text>

        <HStack gap={3} align="center" justify="between" wrap="wrap">
          <HStack gap={2} align="center">
            <Badge variant="success" label="Grade: A+" />
            <Text size="sm" color="secondary">
              Network Health
            </Text>
          </HStack>
          <Button
            variant="primary"
            label={isScanning ? 'Scanning…' : 'Scan Network'}
            isDisabled={isScanning}
            onClick={runScan}
            icon={isScanning ? <Spinner size="sm" /> : <Icon icon={Network} size="sm" />}
          />
        </HStack>

        {isScanning && (
          <Card padding={4}>
            <HStack gap={2} align="center" justify="center">
              <Spinner />
              <Text>Scanning LAN devices…</Text>
            </HStack>
          </Card>
        )}

        {scanned && !isScanning && (
          <>
            <Card padding={2}>
              <Table
                columns={columns}
                data={devices}
                idKey="ip"
                hasHover
                density="balanced"
                textOverflow="truncate"
              />
            </Card>
            <HStack gap={2} align="center">
              <Badge variant="info" label={`${devices.length} devices`} />
              <Text size="sm" color="secondary">
                Click a device to see open ports and details
              </Text>
            </HStack>
          </>
        )}
      </VStack>
  );
}
