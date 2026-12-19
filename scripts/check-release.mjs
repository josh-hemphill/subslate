import { createHash } from 'node:crypto';
import { appendFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
	releaseTag,
	sourceManifest,
	registryState,
	lookup,
	verifyProvenance,
} from './release-guards.mjs';

const [registry, artifact, mode, ...extra] = process.argv.slice(2);
assert.ok(
	artifact && (!mode || mode === '--published') && !extra.length,
	'Expected exactly one artifact',
);
const required = mode === '--published';
const npm = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const jsr = JSON.parse(await readFile(new URL('../jsr.json', import.meta.url), 'utf8'));
const tag = releaseTag(npm, jsr, process.env.GITHUB_REF_NAME);
const { version } = npm;
const output = { version };
if (registry === 'npm') {
	const archive = resolve(artifact);
	const packed = JSON.parse(
		execFileSync('tar', ['-xOzf', archive, 'package/package.json'], { encoding: 'utf8' }),
	);
	assert.equal(packed.name, npm.name);
	assert.equal(packed.version, version);
	const integrity =
		'sha512-' +
		createHash('sha512')
			.update(await readFile(archive))
			.digest('base64');
	const base = 'https://registry.npmjs.org/' + npm.name;
	output.published = await registryState(
		base + '/' + version,
		integrity,
		(data) => data.dist.integrity,
		required,
	);
	if (output.published) {
		const tags = await lookup(base);
		assert.equal(tags['dist-tags'][tag], version, 'Check npm dist-tag before proceeding');
		assert.ok(tags.versions[version].dist.attestations?.provenance, 'Missing npm provenance');
		verifyProvenance(
			await lookup('https://registry.npmjs.org/-/npm/v1/attestations/subslate@' + version),
			version,
			process.env.GITHUB_SHA,
			integrity,
		);
	}
	output.tarball = archive;
	output['dist-tag'] = tag;
} else if (registry === 'jsr') {
	const expected = await sourceManifest(resolve(artifact));
	output.published = await registryState(
		'https://jsr.io/' + jsr.name + '/' + version + '_meta.json',
		expected,
		(data) => data.manifest,
		required,
	);
} else throw new Error('Expected npm or jsr');
if (process.env.GITHUB_OUTPUT)
	await appendFile(
		process.env.GITHUB_OUTPUT,
		Object.entries(output)
			.map(([key, value]) => key + '=' + value + '\n')
			.join(''),
	);
console.log(output);
