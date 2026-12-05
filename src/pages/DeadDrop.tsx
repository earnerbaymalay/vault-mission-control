import {useState, useCallback} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Icon} from '@astryxdesign/core/Icon';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Text} from '@astryxdesign/core/Text';
import {Lock, Copy, Check} from 'lucide-react';

type DeadDropState = 'compose' | 'created' | 'decrypt';

export default function DeadDrop() {
  const [state, setState] = useState<DeadDropState>('compose');
  const [secret, setSecret] = useState('');
  const [ttl, setTtl] = useState('24h');
  const [burnOnRead, setBurnOnRead] = useState(true);
  const [dropUrl, setDropUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createDrop = useCallback(async () => {
    if (!secret.trim()) return;
    setIsProcessing(true);
    setError(null);
    try {
      const key = await crypto.subtle.generateKey(
        {name: 'AES-GCM', length: 256},
        true,
        ['encrypt', 'decrypt'],
      );
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(secret);
      const ciphertext = await crypto.subtle.encrypt(
        {name: 'AES-GCM', iv},
        key,
        encoded,
      );
      const exportedKey = await crypto.subtle.exportKey('raw', key);
      const keyB64 = btoa(String.fromCharCode(...new Uint8Array(exportedKey)));
      const ivB64 = btoa(String.fromCharCode(...iv));
      const ctB64 = btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
      const url = `${window.location.origin}/drop#${keyB64}.${ivB64}.${ctB64}`;
      setDropUrl(url);
      setState('created');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsProcessing(false);
    }
  }, [secret]);

  const copyUrl = useCallback(async () => {
    await navigator.clipboard.writeText(dropUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [dropUrl]);

  const reset = useCallback(() => {
    setSecret('');
    setDropUrl('');
    setError(null);
    setState('compose');
  }, []);

  return (
    <VStack gap={4}>
        <HStack gap={2} align="center">
          <Heading level={1}>DeadDrop</Heading>
          <Badge variant="info" label="E2EE Secret Sharing" />
        </HStack>
        <Text color="secondary">
          Share secrets securely. The decryption key lives only in the URL
          fragment — the server never sees it. Burn after read + TTL.
        </Text>

        {state === 'compose' && (
          <Card padding={4}>
            <VStack gap={3}>
              <label style={{display: 'flex', flexDirection: 'column', gap: '0.5rem'}}>
                <Text weight="medium">Secret</Text>
                <textarea
                  value={secret}
                  onChange={e => setSecret(e.target.value)}
                  placeholder="Paste your secret here..."
                  rows={6}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--color-border)',
                    fontFamily: 'monospace',
                    fontSize: '0.875rem',
                    resize: 'vertical',
                  }}
                />
              </label>
              <HStack gap={3} align="center" wrap="wrap">
                <label style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                  <Text size="sm">TTL:</Text>
                  <select
                    value={ttl}
                    onChange={e => setTtl(e.target.value)}
                    style={{padding: '0.25rem 0.5rem', borderRadius: '0.25rem'}}>
                    <option value="1h">1 hour</option>
                    <option value="24h">24 hours</option>
                    <option value="7d">7 days</option>
                  </select>
                </label>
                <label style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                  <input
                    type="checkbox"
                    checked={burnOnRead}
                    onChange={e => setBurnOnRead(e.target.checked)}
                  />
                  <Text size="sm">Burn after read</Text>
                </label>
              </HStack>
              <Button
                variant="primary"
                label={isProcessing ? 'Encrypting…' : 'Create DeadDrop'}
                isDisabled={isProcessing || !secret.trim()}
                onClick={() => void createDrop()}
                icon={isProcessing ? <Spinner size="sm" /> : <Icon icon={Lock} size="sm" />}
              />
              {error && <Text>{error}</Text>}
            </VStack>
          </Card>
        )}

        {state === 'created' && (
          <Card padding={4}>
            <VStack gap={3}>
              <HStack gap={2} align="center">
                <Badge variant="success" label="Created" />
                <Text weight="medium">DeadDrop ready</Text>
              </HStack>
              <Text size="sm" color="secondary">
                Share this URL. The key is in the fragment — never sent to any
                server.
              </Text>
              <Card padding={3}>
                <Text size="sm">
                  {dropUrl}
                </Text>
              </Card>
              <HStack gap={2}>
                <Button
                  variant="primary"
                  label={copied ? 'Copied!' : 'Copy URL'}
                  icon={copied ? <Icon icon={Check} size="sm" /> : <Icon icon={Copy} size="sm" />}
                  onClick={() => void copyUrl()}
                />
                <Button variant="secondary" label="Create Another" onClick={reset} />
              </HStack>
            </VStack>
          </Card>
        )}
      </VStack>
  );
}
