import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { parseAllowedList, readTriageInput, validateTriage } from './validateTriage';

export class TriageValidator implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Triage Validator',
		name: 'triageValidator',
		icon: { light: 'file:triageValidator.svg', dark: 'file:triageValidator.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: 'Validate classification',
		description:
			'Checks category, priority, email, summary and confidence, then routes items that fail.',
		defaults: {
			name: 'Triage Validator',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main, NodeConnectionTypes.Main],
		outputNames: ['Valid', 'Needs review'],
		usableAsTool: true,
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Validate',
						value: 'validate',
						action: 'Validate a triage result',
						description: 'Check the classification and route items that fail',
					},
				],
				default: 'validate',
			},
			{
				displayName: 'Allowed Categories',
				name: 'allowedCategories',
				type: 'string',
				default: 'billing, technical, sales',
				hint: 'Comma-separated. The comparison is case-sensitive.',
				description: 'Categories that may be routed automatically',
			},
			{
				displayName: 'Allowed Priorities',
				name: 'allowedPriorities',
				type: 'string',
				default: 'low, medium, high',
				hint: 'Comma-separated. The comparison is case-sensitive.',
				description: 'Priorities that may be routed automatically',
			},
			{
				displayName: 'Confidence Threshold',
				name: 'confidenceThreshold',
				type: 'number',
				default: 0.7,
				typeOptions: {
					minValue: 0,
					maxValue: 1,
					numberPrecision: 2,
				},
				description: 'Minimum confidence required for an item to be valid',
			},
			{
				displayName: 'If Invalid',
				name: 'onInvalid',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Route to Needs Review',
						value: 'route',
						description: 'Send the item to the Needs review output with validationErrors',
					},
					{
						name: 'Throw an Error',
						value: 'throw',
						description: 'Fail the execution',
					},
				],
				default: 'route',
				description: 'What to do when an item fails validation',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const validItems: INodeExecutionData[] = [];
		const reviewItems: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				if (operation !== 'validate') {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex,
					});
				}

				const allowedCategories = parseAllowedList(
					this.getNodeParameter('allowedCategories', itemIndex) as string,
				);
				const allowedPriorities = parseAllowedList(
					this.getNodeParameter('allowedPriorities', itemIndex) as string,
				);
				const confidenceThreshold = this.getNodeParameter(
					'confidenceThreshold',
					itemIndex,
				) as number;
				const onInvalid = this.getNodeParameter('onInvalid', itemIndex) as string;

				if (typeof confidenceThreshold !== 'number' || !Number.isFinite(confidenceThreshold)) {
					throw new NodeOperationError(this.getNode(), 'Confidence threshold must be a number', {
						itemIndex,
					});
				}

				const item = items[itemIndex];
				const result = validateTriage(readTriageInput(item.json), {
					allowedCategories,
					allowedPriorities,
					confidenceThreshold,
				});

				if (result.valid) {
					validItems.push({
						json: item.json,
						binary: item.binary,
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (onInvalid === 'throw' && !this.continueOnFail()) {
					throw new NodeOperationError(this.getNode(), result.errors.join('; '), { itemIndex });
				}

				reviewItems.push({
					json: {
						...item.json,
						validationErrors: result.errors,
					},
					binary: item.binary,
					pairedItem: { item: itemIndex },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					reviewItems.push({
						json: { ...items[itemIndex].json },
						pairedItem: { item: itemIndex },
						error: error as NodeOperationError,
					});
					continue;
				}

				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [validItems, reviewItems];
	}
}
