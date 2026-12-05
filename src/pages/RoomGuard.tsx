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
import {Camera, Bluetooth, Eye, CheckCircle} from 'lucide-react';

type CameraDevice = {
  ip: string;
  type: string;
  path: string;
  risk: 'high' | 'medium' | 'low';
};

type BleTracker = {
  name: string;
  mac: string;
  rssi: number;
  type: string;
};

const SAMPLE_CAMERAS: CameraDevice[] = [
  {ip: '192.168.1.50', type: 'RTSP Stream', path: '/live/ch0', risk: 'high'},
  {ip: '192.168.1.51', type: 'ONVIF Device', path: '/onvif/device_service', risk: 'high'},
];

const SAMPLE_TRACKERS: BleTracker[] = [
  {name: 'AirTag', mac: '4C:32:75:XX:XX:XX', rssi: -45, type: 'Apple Find My'},
  {name: 'SmartTag', mac: '84:25:3F:XX:XX:XX', rssi: -62, type: 'Samsung SmartThings'},
];

const CHECKLIST = [
  'Turn off all lights and scan for IR LED glints with phone camera',
  'Use EMF detector app to sweep for wireless signals',
  'Check smoke detectors, clocks, and chargers for hidden lenses',
  'Inspect mirrors with flashlight at 45° angle',
  'Check air vents and ceiling fixtures',
];

export default function RoomGuard() {
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [trackers, setTrackers] = useState<BleTracker[]>([]);
  const [scanned, setScanned] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());

  const runScan = () => {
    setIsScanning(true);
    setTimeout(() => {
      setCameras(SAMPLE_CAMERAS);
      setTrackers(SAMPLE_TRACKERS);
      setScanned(true);
      setIsScanning(false);
    }, 2000);
  };

  const toggleCheck = (idx: number) => {
    setCheckedItems(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const cameraColumns: TableColumn<CameraDevice>[] = [
    {
      key: 'ip',
      header: 'IP Address',
      width: pixel(120),
      renderCell: row => <Text weight="medium">{row.ip}</Text>,
    },
    {
      key: 'type',
      header: 'Type',
      width: proportional(2),
      renderCell: row => <Text>{row.type}</Text>,
    },
    {
      key: 'path',
      header: 'Path',
      width: proportional(2),
      renderCell: row => <Text size="sm" color="secondary">{row.path}</Text>,
    },
    {
      key: 'risk',
      header: 'Risk',
      width: pixel(80),
      renderCell: row => (
        <Badge
          variant={row.risk === 'high' ? 'error' : row.risk === 'medium' ? 'warning' : 'neutral'}
          label={row.risk.toUpperCase()}
        />
      ),
    },
  ];

  const trackerColumns: TableColumn<BleTracker>[] = [
    {
      key: 'name',
      header: 'Device',
      width: proportional(2),
      renderCell: row => (
        <HStack gap={1} align="center">
          <Icon icon={Bluetooth} size="sm" />
          <Text weight="medium">{row.name}</Text>
        </HStack>
      ),
    },
    {
      key: 'mac',
      header: 'MAC',
      width: pixel(140),
      renderCell: row => <Text size="sm" color="secondary">{row.mac}</Text>,
    },
    {
      key: 'rssi',
      header: 'RSSI',
      width: pixel(70),
      align: 'end',
      renderCell: row => <Text>{row.rssi} dBm</Text>,
    },
    {
      key: 'type',
      header: 'Type',
      width: proportional(2),
      renderCell: row => <Text size="sm">{row.type}</Text>,
    },
  ];

  return (
    <VStack gap={4}>
        <HStack gap={2} align="center">
          <Heading level={1}>RoomGuard</Heading>
          <Badge variant="info" label="Hidden Camera Detector" />
        </HStack>
        <Text color="secondary">
          Find hidden cameras in Airbnb/hotels. LAN RTSP/ONVIF camera scan +
          persistent BLE tracker detection (AirTag/SmartTag) + IR glint & EMF
          sweep checklist. Zero ads, zero telemetry.
        </Text>

        <Button
          variant="primary"
          label={isScanning ? 'Scanning…' : 'Start Scan'}
          isDisabled={isScanning}
          onClick={runScan}
          icon={isScanning ? <Spinner size="sm" /> : <Icon icon={Camera} size="sm" />}
        />

        {isScanning && (
          <Card padding={4}>
            <HStack gap={2} align="center" justify="center">
              <Spinner />
              <Text>Scanning network for cameras and BLE trackers…</Text>
            </HStack>
          </Card>
        )}

        {scanned && !isScanning && (
          <>
            {cameras.length > 0 && (
              <Card padding={2}>
                <VStack gap={2}>
                  <HStack gap={2} align="center">
                    <Icon icon={Camera} size="sm" />
                    <Heading level={3}>Suspicious Cameras ({cameras.length})</Heading>
                  </HStack>
                  <Table
                    columns={cameraColumns}
                    data={cameras}
                    idKey="ip"
                    hasHover
                    density="balanced"
                    textOverflow="truncate"
                  />
                </VStack>
              </Card>
            )}

            {trackers.length > 0 && (
              <Card padding={2}>
                <VStack gap={2}>
                  <HStack gap={2} align="center">
                    <Icon icon={Bluetooth} size="sm" />
                    <Heading level={3}>BLE Trackers ({trackers.length})</Heading>
                  </HStack>
                  <Table
                    columns={trackerColumns}
                    data={trackers}
                    idKey="mac"
                    hasHover
                    density="balanced"
                    textOverflow="truncate"
                  />
                </VStack>
              </Card>
            )}

            <Card padding={4}>
              <VStack gap={2}>
                <HStack gap={2} align="center">
                  <Icon icon={Eye} size="sm" />
                  <Heading level={3}>Manual Sweep Checklist</Heading>
                </HStack>
                {CHECKLIST.map((item, idx) => (
                  <HStack
                    key={idx}
                    gap={2}
                    align="center"
                    onClick={() => toggleCheck(idx)}
                    style={{cursor: 'pointer'}}>
                    <Icon
                      icon={checkedItems.has(idx) ? CheckCircle : Eye}
                      size="sm"
                    />
                    <Text
                      size="sm"
                      style={{
                        textDecoration: checkedItems.has(idx)
                          ? 'line-through'
                          : 'none',
                        opacity: checkedItems.has(idx) ? 0.5 : 1,
                      }}>
                      {item}
                    </Text>
                  </HStack>
                ))}
              </VStack>
            </Card>
          </>
        )}
      </VStack>
  );
}
