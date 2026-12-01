import { config } from '@n8n/node-cli/eslint';

export default [
	...config,
	{
		files: ['package.json'],
		rules: {
			// Name only. The package does not publish an email address.
			'@n8n/community-nodes/valid-author': 'off',
		},
	},
	{
		files: ['test/**/*.ts', 'vitest.config.ts'],
		rules: {
			// Vitest is a devDependency. The cloud import check allows those when it
			// can read package.json; skip it for the test files.
			'@n8n/community-nodes/no-restricted-imports': 'off',
		},
	},
];
