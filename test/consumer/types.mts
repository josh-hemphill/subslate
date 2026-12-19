import format, { createEscapes, getDefaultOptions, getSeparators, subslate } from 'subslate';
import type { Options, Sanitizer, StartStopPair, StartStopPairs } from 'subslate';

export { subslate, type Options, type PlaceholderKeys, type TemplateContext } from 'subslate';

const sanitizer: Sanitizer = ({ value, at }) => (at === undefined ? String(value) : '');
const pair = ['${', '}'] as const satisfies StartStopPair;
const mixed = ['|', pair] as const satisfies StartStopPairs;
const options: Partial<Options> = { startStopPairs: mixed, sanitizer };

export const rendered: string = format('|a| ${a}', { a: 'A' }, options);
export const symmetric: string = subslate('|a|', { a: 'A' }, { startStopPairs: '|' });
export const normalized = getDefaultOptions({ startStopPairs: pair });
export const escapes: string[] = createEscapes('.', { html: true });
export const periods: string[] = getSeparators(false).per;

declare const dynamicTemplate: string;
export const dynamic: string = subslate(dynamicTemplate, {});
export const missing: string = subslate('${missing}', {});
const readmeOptions = {
	startStopPairs: ['|', ['<%', '%>']],
	allowUnquotedProps: true,
	allowRootBracket: true,
	sanitizer: ({ isEmpty, value }) => (isEmpty ? '' : String(value)),
} as const satisfies Partial<Options>;
export const example: string = subslate(
	'|user.name| <% [user].name %>',
	{ user: { name: 'Ada' } },
	readmeOptions,
);
