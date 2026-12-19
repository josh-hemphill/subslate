import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['src/**/*.test.ts'],
		coverage: {
			thresholds: { statements: 97.66, branches: 94.94, functions: 98.11, lines: 100 },
			include: ['src/**/*.ts'],
			exclude: ['src/**/*.test.ts', 'src/**/test-utils.ts'],
		},
	},
});
