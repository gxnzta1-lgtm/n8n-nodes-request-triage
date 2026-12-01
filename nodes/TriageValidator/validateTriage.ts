export interface TriageValidationOptions {
	allowedCategories: string[];
	allowedPriorities: string[];
	confidenceThreshold: number;
}

export interface TriageValidationResult {
	valid: boolean;
	errors: string[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TRIAGE_FIELDS = ['category', 'priority', 'summary', 'customer_email', 'confidence'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatList(values: string[]): string {
	return values.join(', ');
}

/**
 * The Basic LLM Chain puts the parsed object on `output`. A flat item with
 * the same fields is accepted too, so the check can run after a Set node.
 */
export function readTriageInput(item: unknown): Record<string, unknown> {
	if (!isRecord(item)) {
		return {};
	}

	const output = item.output;
	if (isRecord(output) && TRIAGE_FIELDS.some((field) => field in output)) {
		return output;
	}

	return item;
}

export function parseAllowedList(value: string): string[] {
	const seen = new Set<string>();
	const result: string[] = [];

	for (const part of value.split(',')) {
		const entry = part.trim();
		if (entry === '' || seen.has(entry)) {
			continue;
		}
		seen.add(entry);
		result.push(entry);
	}

	return result;
}

export function validateTriage(
	input: Record<string, unknown>,
	options: TriageValidationOptions,
): TriageValidationResult {
	const errors: string[] = [];
	const category = input.category;
	const priority = input.priority;
	const summary = input.summary;
	const customerEmail = input.customer_email;
	const confidence = input.confidence;

	if (typeof category !== 'string' || !options.allowedCategories.includes(category)) {
		errors.push(
			typeof category === 'string' && category !== ''
				? `category "${category}" is not one of: ${formatList(options.allowedCategories)}`
				: `category must be one of: ${formatList(options.allowedCategories)}`,
		);
	}

	if (typeof priority !== 'string' || !options.allowedPriorities.includes(priority)) {
		errors.push(
			typeof priority === 'string' && priority !== ''
				? `priority "${priority}" is not one of: ${formatList(options.allowedPriorities)}`
				: `priority must be one of: ${formatList(options.allowedPriorities)}`,
		);
	}

	if (customerEmail !== null) {
		if (typeof customerEmail !== 'string' || !EMAIL_PATTERN.test(customerEmail)) {
			errors.push('customer_email must be a valid email address or null');
		}
	}

	if (typeof summary !== 'string' || summary.trim() === '') {
		errors.push('summary must be a non-empty string');
	}

	if (typeof confidence !== 'number' || !Number.isFinite(confidence)) {
		errors.push('confidence must be a number');
	} else if (confidence < options.confidenceThreshold) {
		errors.push(`confidence ${confidence} is below the threshold ${options.confidenceThreshold}`);
	}

	return {
		valid: errors.length === 0,
		errors,
	};
}
