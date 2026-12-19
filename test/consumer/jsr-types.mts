import format, { subslate } from '@josh-hemphill/subslate';
import type { Options, Sanitizer } from '@josh-hemphill/subslate';

export {
	subslate,
	type Options,
	type PlaceholderKeys,
	type TemplateContext,
} from '@josh-hemphill/subslate';

const sanitizer: Sanitizer = ({ value }) => String(value);
const options: Partial<Options> = { startStopPairs: '||', sanitizer };

export const esm: string = format('||x||', { x: 'world' }, options);
export const named: typeof format = subslate;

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
