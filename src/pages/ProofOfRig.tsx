import {useState, useCallback} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Icon} from '@astryxdesign/core/Icon';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Text} from '@astryxdesign/core/Text';
import {Upload} from 'lucide-react';

type VerifyResult = {
  valid: boolean;
  error?: string;
  cert?: Record<string, unknown>;
  canonicalPayload?: string;
  formattedType?: string;
  pubkeyMatchesEmbedded?: boolean;
  expired?: boolean;
};

async function verifyCertificate(rawCertJson: string): Promise<VerifyResult> {
  try {
    const cleaned = rawCertJson.replace(/^\uFEFF/, '').trim();
    if (!cleaned) return {valid: false, error: 'Certificate JSON is empty'};
    const cert = JSON.parse(cleaned);
    if (!cert || typeof cert !== 'object' || Array.isArray(cert))
      return {valid: false, error: 'Certificate must be a JSON object'};
    if (!cert.signature || typeof cert.signature !== 'string')
      return {valid: false, error: 'Missing signature field'};

    const pubkeyStr =
      typeof cert.public_key === 'string' ? cert.public_key : '';
    if (!pubkeyStr) return {valid: false, error: 'Missing public_key field'};

    const decodeBytes = (str: string, expected: number) => {
      const trimmed = str.trim().replace(/^0x/i, '');
      let bytes: Uint8Array;
      const hexLen = expected * 2;
      if (trimmed.length === hexLen && /^[0-9a-fA-F]+$/.test(trimmed)) {
        bytes = new Uint8Array(expected);
        for (let i = 0; i < hexLen; i += 2)
          bytes[i / 2] = parseInt(trimmed.slice(i, i + 2), 16);
      } else {
        const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
        const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
        const bin = atob(padded);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      }
      if (bytes.length !== expected) throw new Error('Invalid byte length');
      return bytes;
    };

      const publicKeyBytes = decodeBytes(pubkeyStr, 32) as Uint8Array<ArrayBuffer>;
      const signatureBytes = decodeBytes(cert.signature, 64) as Uint8Array<ArrayBuffer>;

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      publicKeyBytes,
      {name: 'Ed25519'},
      false,
      ['verify'],
    );
    const payloadBytes = new TextEncoder().encode(JSON.stringify(cert.payload));
    const valid = await crypto.subtle.verify(
      {name: 'Ed25519'},
      cryptoKey,
      signatureBytes,
      payloadBytes,
    );

    const expired = cert.expires_at
      ? new Date(cert.expires_at).getTime() < Date.now()
      : false;

    return {valid, cert, expired};
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export default function ProofOfRig() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFile = useCallback(async (file: File) => {
    setIsLoading(true);
    setFileName(file.name);
    try {
      const text = await file.text();
      const res = await verifyCertificate(text);
      setResult(res);
    } catch (err) {
      setResult({
        valid: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) void handleFile(file);
    },
    [handleFile],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) void handleFile(file);
    },
    [handleFile],
  );

  return (
    <VStack gap={4}>
        <HStack gap={2} align="center">
          <Heading level={1}>ProofOfRig</Heading>
          <Badge variant="info" label="HWCert Verifier" />
        </HStack>
        <Text color="secondary">
          Drop a .hwcert file to verify its Ed25519 signature and view hardware
          details.
        </Text>

        <Card
          padding={6}
          onDragOver={e => e.preventDefault()}
          onDrop={handleDrop}>
          <VStack gap={3} align="center" justify="center">
            <Icon icon={Upload} size="lg" />
            <Text>Drag & drop a .hwcert file here, or click to browse</Text>
            <input
              type="file"
              accept=".hwcert,.json"
              onChange={handleInputChange}
              style={{display: 'none'}}
              id="file-input"
            />
            <Button
              variant="secondary"
              label="Browse Files"
              onClick={() => document.getElementById('file-input')?.click()}
            />
          </VStack>
        </Card>

        {isLoading && (
          <Card padding={4}>
            <HStack gap={2} align="center" justify="center">
              <Spinner />
              <Text>Verifying…</Text>
            </HStack>
          </Card>
        )}

        {result && !isLoading && (
          <Card padding={4}>
            <VStack gap={3}>
              <HStack gap={2} align="center">
                <Badge
                  variant={result.valid ? 'success' : 'error'}
                  label={result.valid ? 'VALID' : 'INVALID'}
                />
                <Text weight="medium">{fileName}</Text>
              </HStack>
              {result.error && (
                <Text>{result.error}</Text>
              )}
              {result.expired && (
                <Badge variant="warning" label="Expired" />
              )}
              {result.cert && (
                <VStack gap={1}>
                  <Text size="sm" color="secondary">
                    Subject: {String(result.cert.subject ?? '—')}
                  </Text>
                  <Text size="sm" color="secondary">
                    Issuer: {String(result.cert.issuer ?? '—')}
                  </Text>
                  <Text size="sm" color="secondary">
                    Type: {String(result.cert.cert_type ?? '—')}
                  </Text>
                  <Text size="sm" color="secondary">
                    Issued: {String(result.cert.issued_at ?? '—')}
                  </Text>
                  {Boolean(result.cert.expires_at) && (
                    <Text size="sm" color="secondary">
                      Expires: {String(result.cert.expires_at)}
                    </Text>
                  )}
                </VStack>
              )}
            </VStack>
          </Card>
        )}
      </VStack>
  );
}
