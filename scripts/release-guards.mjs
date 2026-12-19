import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export function releaseTag(npm, jsr, ref) {
	assert.equal(npm.name, 'subslate');
	assert.equal(jsr.name, '@josh-hemphill/subslate');
	assert.equal(npm.version, jsr.version);
	assert.match(npm.version, /^\d+\.\d+\.\d+(-beta\.\d+)?$/);
	assert.equal(ref, 'v' + npm.version);
	return npm.version.includes('-') ? 'beta' : 'latest';
}

export async function sourceManifest(stage) {
	const paths = [
		'LICENSE',
		'README.md',
		'jsr.json',
		'src/index.ts',
		'src/lib/context.ts',
		'src/lib/escapes.ts',
		'src/lib/index.ts',
		'src/lib/typing.ts',
		'src/lib/utils.ts',
	];
	const entries = await readdir(stage, { recursive: true, withFileTypes: true });
	const files = entries
		.filter((e) => !e.isDirectory())
		.map((e) =>
			join(e.parentPath, e.name)
				.slice(stage.length + 1)
				.replaceAll('\\', '/'),
		);
	assert.deepEqual(files.sort(), paths);
	const manifest = {};
	for (const path of paths) {
		const bytes = await readFile(join(stage, path));
		manifest['/' + path] = {
			size: bytes.length,
			checksum: 'sha256-' + createHash('sha256').update(bytes).digest('hex'),
		};
	}
	return manifest;
}

// Only post-publication reads may wait for registry propagation. Never retry
// the publish operation or a content/provenance mismatch.
class PendingMetadata extends Error {}

export async function afterPublish(required, read, pause = delay) {
	for (let attempt = 1; ; attempt++) {
		try {
			return await read();
		} catch (error) {
			if (!required || !(error instanceof PendingMetadata) || attempt === 4) throw error;
			await pause(5000);
		}
	}
}

export async function installConsumer(live, install, pause = delay) {
	return afterPublish(
		live,
		() => {
			try {
				return install();
			} catch (error) {
				if (live && /\b(?:E404|ETARGET)\b/.test(error.stderr?.toString() ?? ''))
					throw new PendingMetadata('npm version not yet available', { cause: error });
				throw error;
			}
		},
		pause,
	);
}

async function lookup(url) {
	const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
	if (response.status === 404) return null;
	if (response.status === 503) throw new PendingMetadata('Registry unavailable at ' + url);
	if (!response.ok) throw new Error(`Registry lookup failed with ${response.status} at ${url}.`);
	const data = await response.json();
	assert.ok(data && typeof data === 'object' && !Array.isArray(data), 'Invalid registry response');
	return data;
}

export async function registryState(url, expected, select, required = false) {
	const data = await lookup(url);
	if (data === null && !required) return false;
	if (!data) throw new PendingMetadata('Published version unavailable');
	assert.deepEqual(select(data), expected, 'Registry contents differ from approved artifact');
	return true;
}

export async function checkNpmMetadata(base, tag, version, sha, integrity) {
	const tags = await lookup(base);
	if (tags?.['dist-tags']?.[tag] !== version)
		throw new PendingMetadata('Check npm dist-tag before proceeding');
	if (!tags.versions?.[version]?.dist?.attestations?.provenance)
		throw new PendingMetadata('Missing npm provenance');
	verifyProvenance(
		await lookup('https://registry.npmjs.org/-/npm/v1/attestations/subslate@' + version),
		version,
		sha,
		integrity,
	);
}

// npm audit signatures authenticates the installed package. Also bind the
// provenance statement to the reviewed workflow, tag, commit and archive.
export function verifyProvenance(bundle, version, sha, integrity) {
	const predicate = 'https://slsa.dev/provenance/v1';
	if (bundle == null) throw new PendingMetadata('Missing attestation response');
	assert.ok(Array.isArray(bundle.attestations), 'Invalid attestation response');
	const entries = bundle.attestations.filter((entry) => entry?.predicateType === predicate);
	if (!entries.length) throw new PendingMetadata('Missing SLSA provenance');
	assert.equal(entries.length, 1, 'Ambiguous SLSA provenance');
	const payload = entries[0].bundle?.dsseEnvelope?.payload;
	assert.ok(typeof payload === 'string' && payload.length, 'Missing SLSA envelope');
	const statement = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
	assert.equal(statement.predicateType, predicate);
	const definition = statement.predicate.buildDefinition;
	assert.equal(
		definition.buildType,
		'https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1',
		'Wrong provenance build type',
	);
	const repository = 'https://github.com/josh-hemphill/subslate';
	const ref = 'refs/tags/v' + version;
	assert.deepEqual(definition.externalParameters.workflow, {
		repository,
		ref,
		path: '.github/workflows/release.yml',
	});
	assert.ok(
		sha &&
			definition.resolvedDependencies.some(
				(dep) => dep.uri === 'git+' + repository + '@' + ref && dep.digest.gitCommit === sha,
			),
		'Wrong release commit',
	);
	assert.ok(
		statement.subject.some(
			(subject) =>
				subject.name === 'pkg:npm/subslate@' + version &&
				subject.digest.sha512 === Buffer.from(integrity.slice(7), 'base64').toString('hex'),
		),
		'Wrong provenance digest',
	);
}
