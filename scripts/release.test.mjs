import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	afterPublish,
	installConsumer,
	checkNpmMetadata,
	verifyProvenance,
	releaseTag,
	registryState,
	sourceManifest,
} from './release-guards.mjs';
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
				buildType: 'https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1',
				externalParameters: { workflow },
				resolvedDependencies: [
					{ uri: 'git+' + repository + '@' + workflow.ref, digest: { gitCommit: 'abc' } },
				],
			},
		},
	};
	const predicateType = statement.predicateType;
	function verify(sha = 'abc', integrity = 'sha512-q80=') {
		const payload = Buffer.from(JSON.stringify(statement)).toString('base64');
		verifyProvenance(
			{
				attestations: [
					null,
					{},
					{ predicateType: 'other', bundle: { dsseEnvelope: { payload: 'not-json' } } },
					{ predicateType, bundle: { dsseEnvelope: { payload } } },
				],
			},
			'2.0.0',
			sha,
			integrity,
		);
	}
	verify();
	assert.throws(() => verify('def'));
	assert.throws(() => verify('abc', 'sha512-AAAA'));
	const definition = statement.predicate.buildDefinition;
	const buildType = definition.buildType;
	definition.buildType = 'unrelated';
	assert.throws(() => verify(), /build type/);
	definition.buildType = buildType;
	assert.throws(() => verifyProvenance(null), /Missing attestation/);
	assert.throws(
		() => verifyProvenance({ attestations: [{ predicateType }] }),
		/Missing SLSA envelope/,
	);
	assert.throws(
		() => verifyProvenance({ attestations: [{ predicateType }, { predicateType }] }),
		/Ambiguous/,
	);
	workflow.path = 'other.yml';
	assert.throws(() => verify());
});

test('post-publish reads retry propagation only and stop after four attempts', async (t) => {
	let attempts = 0;
	let status = 404;
	const pause = async (ms) => assert.equal(ms, 5000);
	t.mock.method(globalThis, 'fetch', async () => {
		attempts++;
		return Response.json({ hash: 'actual' }, { status });
	});
	const check = (expected = 'actual') => registryState('url', expected, (data) => data.hash, true);
	assert.equal(
		await afterPublish(true, check, async () => {
			status = 200;
		}),
		true,
	);
	assert.equal(attempts, 2);
	attempts = 0;
	await assert.rejects(
		afterPublish(true, () => check('wrong'), pause),
		/contents differ/,
	);
	assert.equal(attempts, 1);
	for (status of [404, 503]) {
		attempts = 0;
		await assert.rejects(afterPublish(true, check, pause), /unavailable/);
		assert.equal(attempts, 4);
		attempts = 0;
		await assert.rejects(afterPublish(false, check, pause));
		assert.equal(attempts, 1);
	}
});

test('stale npm tags and missing attestations are retried, invalid provenance is not', async (t) => {
	const responses = [
		null,
		{ 'dist-tags': { latest: '1' } },
		{
			'dist-tags': { latest: '2' },
			versions: { 2: { dist: { attestations: { provenance: true } } } },
		},
	];
	let attempts = 0;
	t.mock.method(globalThis, 'fetch', async (url) => {
		if (url === 'base')
			return Response.json(responses[Math.min(attempts++, 2)], {
				status: attempts === 1 ? 404 : 200,
			});
		return attempts === 3
			? Response.json({}, { status: 404 })
			: Response.json({ attestations: 'invalid' });
	});
	await assert.rejects(
		afterPublish(
			true,
			() => checkNpmMetadata('base', 'latest', '2'),
			async () => {},
		),
		/Invalid attestation/,
	);
	assert.equal(attempts, 4);
});

test('only live npm install retries an unavailable version', async () => {
	let calls = 0;
	const install = () => {
		if (++calls === 1)
			throw Object.assign(new Error('missing'), { stderr: Buffer.from('npm error code ETARGET') });
		return 'installed';
	};
	assert.equal(await installConsumer(true, install, async () => {}), 'installed');
	assert.equal(calls, 2);
	calls = 0;
	await assert.rejects(
		installConsumer(false, install, async () => {}),
		/missing/,
	);
	assert.equal(calls, 1);
});
