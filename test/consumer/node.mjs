import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import format, { createEscapes, getDefaultOptions, getSeparators, subslate } from 'subslate';

assert.equal(format, subslate);
assert.equal(subslate('😀 ${x} ${y} ${x}', { x: 'expanded', y: 'B' }), '😀 expanded B expanded');
assert.equal(subslate('|x|', { x: 'ok' }, { startStopPairs: '|' }), 'ok');
assert.deepEqual(createEscapes('.', {}), []);
assert.deepEqual(getSeparators(false).per, ['.']);
assert.equal(getDefaultOptions({}).maxNameLength, 256);

const packageRoot = new URL('../', import.meta.resolve('subslate'));
const manifest = JSON.parse(await readFile(new URL('package.json', packageRoot), 'utf8'));
assert.equal(manifest.type, 'module');
assert.deepEqual(manifest.exports['.'], {
	types: './dist/subslate.d.ts',
	default: './dist/subslate.esm.js',
});
assert.deepEqual(manifest.dependencies ?? {}, {});
assert.deepEqual((await readdir(new URL('dist/', packageRoot))).sort(), [
	'subslate.d.ts',
	'subslate.esm.js',
	'subslate.esm.js.map',
	'subslate.js',
	'subslate.js.map',
]);

assert.equal(manifest.name, 'subslate');
assert.equal(manifest.version, process.argv[2]);
for (const key of ['main', 'module', 'browser'])
	assert.equal(manifest[key], manifest.exports['.'].default);
assert.equal(manifest.types, manifest.exports['.'].types);
assert.equal(manifest.unpkg, './dist/subslate.js');
assert.deepEqual((await readdir(packageRoot)).sort(), [
	'CHANGELOG.md',
	'LICENSE',
	'README.md',
	'SECURITY.md',
	'dist',
	'package.json',
]);
assert.equal(
	(await import('node:module')).createRequire(import.meta.url)('subslate').subslate,
	subslate,
);
assert.equal(
	subslate('${A} world${x["y"].0.z}', { A: 'hi', x: { y: [{ z: ', hello' }] } }),
	'hi world, hello',
);
assert.equal(
	subslate(
		'|user.name| <% [user].name %>',
		{ user: { name: 'Ada' } },
		{
			startStopPairs: ['|', ['<%', '%>']],
			allowUnquotedProps: true,
			allowRootBracket: true,
			sanitizer: ({ isEmpty, value }) => (isEmpty ? '' : String(value)),
		},
	),
	'Ada Ada',
);
