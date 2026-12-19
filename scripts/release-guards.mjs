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

export async function lookup(url) {
	const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
	if (response.status === 404) return null;
	if (!response.ok) throw new Error(`Registry lookup failed with ${response.status} at ${url}.`);
	const data = await response.json();
	assert.ok(data && typeof data === 'object' && !Array.isArray(data), 'Invalid registry response');
	return data;
}

export async function registryState(url, expected, select, required = false) {
	const data = await lookup(url);
	if (data === null && !required) return false;
	assert.ok(data, 'Published version unavailable');
	assert.deepEqual(select(data), expected, 'Registry contents differ from approved artifact');
	return true;
}

// npm audit signatures authenticates the installed package. Also bind the
// provenance statement to the reviewed workflow, tag, commit and archive.
export function verifyProvenance(bundle, version, sha, integrity) {
	const statements = bundle.attestations.map((a) =>
		JSON.parse(Buffer.from(a.bundle.dsseEnvelope.payload, 'base64').toString()),
	);
	const statement = statements.find((s) => s.predicateType === 'https://slsa.dev/provenance/v1');
	assert.ok(statement, 'No provenance statement');
	const definition = statement.predicate.buildDefinition;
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
