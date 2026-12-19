export type escapeNames = 'json' | 'html' | 'url' | 'js';

/** Escape styles accepted in object path separators. */
export type EscapeTypeFlags = {
	[K in escapeNames]?: boolean;
};

/** A start delimiter followed by an end delimiter. */
export type StartStopPair = readonly [start: string, stop: string];

/** A symmetric delimiter, a pair, or a list of delimiter strings and pairs. */
export type StartStopPairs = string | StartStopPair | readonly (string | StartStopPair)[];

export type strPairs = [string, string];

/** Subslate configuration. All fields are optional when calling Subslate. */
export type Options = {
	startStopPairs: StartStopPairs;
	escapeSep: false | EscapeTypeFlags;
	maxNameLength: number;
} & ContextOptions;

/** Resolved placeholder data passed to a sanitizer. */
export type SanitizerOptions = {
	isEmpty: boolean;
	id: string;
	at?: number;
	value?: unknown;
};

/** Converts a placeholder's data to its replacement text. */
export type Sanitizer = (value: SanitizerOptions) => string;

export type ContextOptions = {
	allowUnquotedProps: boolean;
	allowRootBracket: boolean;
	sanitizer: Sanitizer;
};

export type obj = Record<string | number, unknown>;

export type sepNames = 'per' | 'opBracket' | 'clBracket' | 'quote' | 'apostrophe' | 'backtick';
export type separators = Record<sepNames, string[]>;

// Bound both loops independently of the runtime parser. A wide result drops
// all requirements, so mixed templates never yield a misleading partial list.
type Padding = ' ' | '\t' | '\r' | '\n';
type NameCharacters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$-';

type SimpleName<
	Text extends string,
	Name extends string = '',
	Trailing extends boolean = false,
	Steps extends unknown[] = [],
> = Text extends ''
	? Name extends ''
		? string
		: Name
	: Steps['length'] extends 64
		? string
		: Text extends `${infer Char}${infer Rest}`
			? Char extends Padding
				? SimpleName<Rest, Name, Name extends '' ? false : true, [...Steps, unknown]>
				: Trailing extends true
					? string
					: NameCharacters extends `${string}${Char}${string}`
						? SimpleName<Rest, `${Name}${Char}`, false, [...Steps, unknown]>
						: string
			: string;

type ScanKeys<
	Text extends string,
	Keys extends string = never,
	Steps extends unknown[] = [],
> = string extends Keys
	? string
	: Text extends `${string}\${${infer Id}}${infer Rest}`
		? Steps['length'] extends 32
			? string
			: ScanKeys<Rest, Keys | SimpleName<Id>, [...Steps, unknown]>
		: Text extends `${string}\${${string}`
			? string
			: Keys;

// Prefix the probe key to avoid inherited names like toString. An open
// template pattern (for example, a string interpolation) only adds an index.
type LiteralKeys<Text extends string> = Text extends unknown
	? Record<never, never> extends Record<`:${Text}`, unknown>
		? string
		: ScanKeys<Text>
	: never;

/**
 * Simple default placeholder names in a literal template, or never for plain text.
 * Dynamic templates, custom syntax and unsupported paths widen to string.
 * Pass the options type as the second argument when using custom delimiters.
 */
export type PlaceholderKeys<
	Text extends string,
	Config extends Partial<Options> = Record<never, never>,
> = Config extends unknown
	? 'startStopPairs' extends keyof Config
		? string
		: 'maxNameLength' extends keyof Config
			? string
			: LiteralKeys<Text>
	: never;

/**
 * Opt-in required values for simple placeholders. Use with satisfies.
 * Dynamic, unsupported and placeholder-free templates keep the open context.
 */
export type TemplateContext<
	Text extends string,
	Config extends Partial<Options> = Record<never, never>,
> = [PlaceholderKeys<Text, Config>] extends [never]
	? obj
	: string extends PlaceholderKeys<Text, Config>
		? obj
		: Record<PlaceholderKeys<Text, Config>, unknown>;
