import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyProvenance, releaseTag, registryState, sourceManifest } from './release-guards.mjs';
import { resolve } from 'node:path';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

test('tag, package and version must agree', () => {
	const npm = { name: 'subslate', version: '2.0.0' };
	const jsr = { name: '@josh-hemphill/subslate', version: npm.version };
	assert.equal(releaseTag(npm, jsr, 'v2.0.0'), 'latest');
	assert.throws(() => releaseTag(npm, jsr, 'v1.0.0'));
	npm.version += '-beta.1';
	assert.throws(() => releaseTag(npm, jsr, 'v' + npm.version));
	jsr.version = npm.version;
	assert.equal(releaseTag(npm, jsr, 'v' + npm.version), 'beta');
});

test('only a 404 permits initial publish, retries require identical contents', async (t) => {
	let status = 404;
	let body = {
		manifest: { '/src/index.ts': { checksum: 'sha256-abc' } },
		dist: { integrity: 'sha512-xyz' },
	};
	t.mock.method(globalThis, 'fetch', async () => Response.json(body, { status }));
	const check = (required = false) =>
		registryState('url', 'sha512-xyz', (data) => data.dist.integrity, required);
	assert.equal(await check(), false);
	await assert.rejects(check(true));
	status = 503;
	await assert.rejects(check());
	status = 200;
	assert.equal(await check(true), true);
	const expected = structuredClone(body.manifest);
	const jsr = () => registryState('url', expected, (data) => data.manifest);
	assert.equal(await jsr(), true);
	body.manifest['/src/index.ts'].checksum = 'different';
	await assert.rejects(jsr());
	body.dist.integrity = 'different';
	await assert.rejects(check());
	body = null;
	await assert.rejects(check());
});

test('incomplete JSR staging is rejected', async () => {
	const dir = await mkdtemp(resolve(tmpdir(), 'jsr-test-'));
	try {
		await writeFile(resolve(dir, 'unexpected'), '');
		await assert.rejects(sourceManifest(dir));
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('provenance must identify this workflow, commit and tarball', () => {
	const repository = 'https://github.com/josh-hemphill/subslate';
	const workflow = { repository, ref: 'refs/tags/v2.0.0', path: '.github/workflows/release.yml' };
	const statement = {
		predicateType: 'https://slsa.dev/provenance/v1',
		subject: [{ name: 'pkg:npm/subslate@2.0.0', digest: { sha512: 'abcd' } }],
		predicate: {
			buildDefinition: {
				externalParameters: { workflow },
				resolvedDependencies: [
					{ uri: 'git+' + repository + '@' + workflow.ref, digest: { gitCommit: 'abc' } },
				],
			},
		},
	};
	function verify(sha = 'abc', integrity = 'sha512-q80=') {
		const payload = Buffer.from(JSON.stringify(statement)).toString('base64');
		verifyProvenance(
			{ attestations: [{ bundle: { dsseEnvelope: { payload } } }] },
			'2.0.0',
			sha,
			integrity,
		);
	}
	verify();
	assert.throws(() => verify('def'));
	assert.throws(() => verify('abc', 'sha512-AAAA'));
	workflow.path = 'other.yml';
	assert.throws(() => verify());
});
