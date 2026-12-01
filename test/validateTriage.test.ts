import { describe, expect, it } from 'vitest';

import {
	parseAllowedList,
	readTriageInput,
	validateTriage,
	type TriageValidationOptions,
} from '../nodes/TriageValidator/validateTriage';

const options: TriageValidationOptions = {
	allowedCategories: ['billing', 'technical', 'sales'],
	allowedPriorities: ['low', 'medium', 'high'],
	confidenceThreshold: 0.7,
};

const validInput = {
	category: 'billing',
	priority: 'high',
	summary:
		'Customer was charged twice for invoice INV-2031 and asks for a refund of the duplicate.',
	customer_email: 'marta.lindqvist@example.com',
	confidence: 0.95,
};

describe('validateTriage', () => {
	it('accepts a complete billing result at or above the threshold', () => {
		expect(validateTriage(validInput, options)).toEqual({ valid: true, errors: [] });
		expect(validateTriage({ ...validInput, confidence: 0.7 }, options).valid).toBe(true);
	});

	it('accepts a null customer email', () => {
		const result = validateTriage({ ...validInput, customer_email: null }, options);
		expect(result.valid).toBe(true);
	});

	it('rejects an address that is missing or malformed', () => {
		const message = 'customer_email must be a valid email address or null';

		expect(validateTriage({ ...validInput, customer_email: undefined }, options).errors).toContain(
			message,
		);
		expect(validateTriage({ ...validInput, customer_email: '' }, options).errors).toContain(
			message,
		);
		expect(validateTriage({ ...validInput, customer_email: 'marta' }, options).errors).toContain(
			message,
		);
		expect(
			validateTriage({ ...validInput, customer_email: 'marta lindqvist@example.com' }, options)
				.errors,
		).toContain(message);
	});

	it('rejects an empty summary, including whitespace', () => {
		expect(validateTriage({ ...validInput, summary: '   ' }, options).errors).toContain(
			'summary must be a non-empty string',
		);
		expect(validateTriage({ ...validInput, summary: 12 }, options).errors).toContain(
			'summary must be a non-empty string',
		);
	});

	it('rejects a category or priority outside the allowed lists', () => {
		const result = validateTriage(
			{ ...validInput, category: 'Billing', priority: 'urgent' },
			options,
		);

		expect(result.valid).toBe(false);
		expect(result.errors).toEqual([
			'category "Billing" is not one of: billing, technical, sales',
			'priority "urgent" is not one of: low, medium, high',
		]);
	});

	it('names every failing field, in a stable order', () => {
		const result = validateTriage(
			{
				category: '',
				priority: '',
				summary: '',
				customer_email: 'not-an-email',
				confidence: '0.95',
			},
			options,
		);

		expect(result.errors).toEqual([
			'category must be one of: billing, technical, sales',
			'priority must be one of: low, medium, high',
			'customer_email must be a valid email address or null',
			'summary must be a non-empty string',
			'confidence must be a number',
		]);
	});

	it('rejects confidence below the threshold and keeps the input unchanged', () => {
		const input = { ...validInput, confidence: 0.69 };
		const result = validateTriage(input, options);

		expect(result).toEqual({
			valid: false,
			errors: ['confidence 0.69 is below the threshold 0.7'],
		});
		expect(input.confidence).toBe(0.69);
	});

	it('uses the threshold it is given', () => {
		const result = validateTriage(
			{ ...validInput, confidence: 0.5 },
			{ ...options, confidenceThreshold: 0.5 },
		);
		expect(result.valid).toBe(true);
	});
});

describe('readTriageInput', () => {
	it('reads the object nested under output', () => {
		const fields = { ...validInput };
		expect(readTriageInput({ output: fields, text: 'ignored' })).toBe(fields);
	});

	it('reads a flat item when output is absent or not a triage object', () => {
		expect(readTriageInput(validInput)).toEqual(validInput);
		expect(readTriageInput({ output: 'plain text', ...validInput }).category).toBe('billing');
	});

	it('returns an empty object for anything that is not a record', () => {
		expect(readTriageInput(null)).toEqual({});
		expect(readTriageInput(['billing'])).toEqual({});
	});
});

describe('parseAllowedList', () => {
	it('trims entries and drops blanks and duplicates', () => {
		expect(parseAllowedList(' billing, technical,sales, billing , ')).toEqual([
			'billing',
			'technical',
			'sales',
		]);
	});
});
