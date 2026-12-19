// The npm and JSR smoke tests each supply their own types.mts entry point.
import { subslate } from './types.mjs';
import type { Options, PlaceholderKeys, TemplateContext } from './types.mjs';

type Equal<A, B> =
	(<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
const message = 'Hello ${name}, you have ${ count } messages, ${name}.';
const values = { name: 'Ada', count: 3 } satisfies TemplateContext<typeof message>;
export const output: string = subslate(message, values);
// @ts-expect-error Missing count.
export const incomplete: TemplateContext<typeof message> = { name: 'Ada' };
// @ts-expect-error Misspelled placeholder.
export const typo: PlaceholderKeys<typeof message> = 'nmae';
// @ts-expect-error Extra property on an object literal.
export const extra = { name: 'Ada', count: 3, typo: true } satisfies TemplateContext<
	typeof message
>;

export const ownValue = { toString: 'Ada' } satisfies TemplateContext<'${toString}'>;
// @ts-expect-error Plain text in the union must not erase the required key.
export const missingName: TemplateContext<'toString' | '${name}'> = {};

declare const dynamic: string;
export const fromString: TemplateContext<typeof dynamic> = { arbitrary: true };
export const partial = subslate('${name} ${count}', { name: 'Ada' });
const custom = { startStopPairs: '|' } as const;
const alternate = '|name| ${literal}';
export const withOptions = subslate(
	alternate,
	{ name: 'Ada' } satisfies TemplateContext<typeof alternate, typeof custom>,
	custom,
);

type Name64 = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijkl';
type Name62 = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij';
type Eight = '${a}${a}${a}${a}${a}${a}${a}${a}';
type Many = `${Eight}${Eight}${Eight}${Eight}`;
type Open = Record<string | number, unknown>;
export type Checks = [
	Expect<Equal<PlaceholderKeys<typeof message>, 'name' | 'count'>>,
	Expect<Equal<PlaceholderKeys<'${\nfoo_1\t}${2}${user-id}'>, 'foo_1' | '2' | 'user-id'>>,
	Expect<Equal<PlaceholderKeys<'${a}' | '${b}'>, 'a' | 'b'>>,
	Expect<Equal<PlaceholderKeys<''>, never>>,
	Expect<Equal<PlaceholderKeys<'${\t }'>, string>>,
	Expect<Equal<PlaceholderKeys<'${$foo}'>, '$foo'>>,
	Expect<Equal<PlaceholderKeys<'${name}${nested${key}}'>, string>>,
	Expect<Equal<PlaceholderKeys<'toString' | 'constructor'>, never>>,
	Expect<Equal<PlaceholderKeys<'toString' | '${name}'>, 'name'>>,
	Expect<Equal<PlaceholderKeys<'${toString}'>, 'toString'>>,
	Expect<Equal<PlaceholderKeys<'plain'>, never>>,
	Expect<Equal<TemplateContext<'plain'>, Open>>,
	Expect<Equal<PlaceholderKeys<string>, string>>,
	Expect<Equal<PlaceholderKeys<`\${name} ${string}`>, string>>,
	Expect<Equal<PlaceholderKeys<'${a}${b.c}'>, string>>,
	Expect<Equal<PlaceholderKeys<'${x["y"].0.z}'>, string>>,
	Expect<Equal<PlaceholderKeys<'${a}${}'>, string>>,
	Expect<Equal<PlaceholderKeys<'${a}${oops'>, string>>,
	Expect<Equal<PlaceholderKeys<'${a b}'>, string>>,
	Expect<Equal<PlaceholderKeys<`\${ ${Name62}\r}`>, Name62>>,
	Expect<Equal<PlaceholderKeys<`\${ ${Name62}\r\n}`>, string>>,
	Expect<Equal<PlaceholderKeys<`\${${Name64}}`>, Name64>>,
	Expect<Equal<PlaceholderKeys<`\${${Name64}m}`>, string>>,
	Expect<Equal<PlaceholderKeys<Many>, 'a'>>,
	Expect<Equal<PlaceholderKeys<`${Many}\${b}`>, string>>,
	Expect<Equal<TemplateContext<string>, Open>>,
	Expect<Equal<TemplateContext<'${user.name}'>, Open>>,
	Expect<Equal<TemplateContext<'${name}', Partial<Options>>, Open>>,
	Expect<Equal<PlaceholderKeys<'${name}', { startStopPairs: '|' }>, string>>,
	Expect<Equal<PlaceholderKeys<'${name}', { maxNameLength: 2 }>, string>>,
	Expect<Equal<PlaceholderKeys<'${name}', { allowRootBracket: true }>, 'name'>>,
];
