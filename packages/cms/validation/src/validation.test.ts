import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PluginManifestSchema,
  auditPluginSourceCode,
  buildExternalPluginPackageJsonSchema,
  createZipArchive,
  extractZipArchive,
  isSafeCssValue,
  isSafeExternalApiUrl,
  sanitizeArchiveEntryPath,
  scanPayloadSecurity,
  signWebhookPayload,
  validateExtensionFolderFiles,
  verifyWebhookSignature,
} from './index.js';

test('Zod schemas, CSS safety, and SSRF URL guards validate properly', () => {
  const valid = PluginManifestSchema.safeParse({
    id: 'demo-plugin',
    name: 'Demo Plugin',
    version: '1.0.0',
    apiVersion: '1.0.0',
    author: 'Valdevra',
    description: 'Demo extension',
    permissions: ['hooks:read'],
  });
  assert.equal(valid.success, true);

  assert.equal(isSafeCssValue('#1E3A8A'), true);
  assert.equal(isSafeCssValue('red; background: url(javascript:alert(1))'), false);
  assert.equal(isSafeExternalApiUrl('https://api.example.com/v1'), true);
  assert.equal(isSafeExternalApiUrl('http://127.0.0.1:8080/internal'), false);
  assert.equal(buildExternalPluginPackageJsonSchema().$schema, 'https://json-schema.org/draft/2020-12/schema');
});

test('auditor, folderValidator, payload scanner, HMAC signing, and ZIP archive work together', async () => {
  const audit = auditPluginSourceCode(
    `api.ui.notify({ title: 'hi' }); eval('1+1');`,
    ['hooks:read']
  );
  assert.equal(audit.valid, false);
  assert.ok(audit.missingPermissions.includes('ui:notify'));

  const folder = validateExtensionFolderFiles('plugin', [
    {
      relativePath: 'acme-widget/manifest.ts',
      content: `export const m = { id: 'acme-widget', version: '1.0.0', apiVersion: '1.0.0' };`,
    },
    { relativePath: 'acme-widget/index.tsx', content: `export default {};` },
  ]);
  assert.equal(folder.folderIdMatchesManifest, true);

  const scan = scanPayloadSecurity({ html: '<script>alert(1)</script>' });
  assert.ok(scan.errors.length > 0);
  const xhtmlScan = scanPayloadSecurity({ href: 'data:application/xhtml+xml,<html/>' });
  assert.ok(xhtmlScan.errors.length > 0);

  const sig = await signWebhookPayload({ ok: true }, 'secret-key');
  const verified = await verifyWebhookSignature({ ok: true }, sig.header, 'secret-key');
  assert.equal(verified.valid, true);

  assert.equal(sanitizeArchiveEntryPath('../../etc/passwd'), null);
  const zip = createZipArchive([{ path: 'acme/hello.txt', content: 'hello' }]);
  const extracted = await extractZipArchive(zip);
  assert.equal(extracted[0]?.content, 'hello');

  // Truncated ZIP central directory metadata (inflated commentLen beyond central dir size)
  const tampered = new Uint8Array(zip);
  const tv = new DataView(tampered.buffer);
  for (let i = tampered.byteLength - 22; i >= 0; i--) {
    if (tv.getUint32(i, true) === 0x06054b50) {
      const cdOff = tv.getUint32(i + 16, true);
      if (tv.getUint32(cdOff, true) === 0x02014b50) {
        tv.setUint16(cdOff + 32, 0xffff, true);
      }
      break;
    }
  }
  await assert.rejects(() => extractZipArchive(tampered), /truncated central directory entry metadata/i);
});
