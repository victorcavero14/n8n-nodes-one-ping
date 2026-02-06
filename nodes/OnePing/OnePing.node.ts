import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	NodeOperationError,
} from 'n8n-workflow';

export class OnePing implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'One-Ping',
		name: 'onePing',
		icon: 'file:onePing.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Send notifications to multiple channels with a single API call',
		defaults: {
			name: 'One-Ping',
		},
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'onePingApi',
				required: true,
			},
		],
		properties: [
			// ------ Operation ------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Send Notification',
						value: 'send',
						description: 'Send a notification to one or more channels',
						action: 'Send a notification',
					},
					{
						name: 'Get Status',
						value: 'getStatus',
						description: 'Check the delivery status of a notification',
						action: 'Get notification status',
					},
				],
				default: 'send',
			},

			// ------ Send: Message ------
			{
				displayName: 'Message',
				name: 'message',
				type: 'string',
				typeOptions: {
					rows: 4,
				},
				required: true,
				default: '',
				placeholder: 'Your order has been shipped!',
				description: 'The notification message (1-4096 characters)',
				displayOptions: { show: { operation: ['send'] } },
			},

			// ------ Send: Channels ------
			{
				displayName: 'Channels',
				name: 'channels',
				type: 'multiOptions',
				required: true,
				options: [
					{ name: 'Discord', value: 'discord' },
					{ name: 'Email', value: 'email' },
					{ name: 'Slack', value: 'slack' },
					{ name: 'SMS', value: 'sms' },
					{ name: 'Telegram', value: 'telegram' },
					{ name: 'WhatsApp', value: 'whatsapp' },
				],
				default: ['telegram'],
				description: 'Channels to deliver the notification to. Configure channels at app.one-ping.com.',
				displayOptions: { show: { operation: ['send'] } },
			},

			// ------ Send: Recipient ------
			{
				displayName: 'Recipient',
				name: 'to',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'user@example.com or +34612345678',
				description: 'The recipient identifier (email, phone number, username, etc.)',
				displayOptions: { show: { operation: ['send'] } },
			},

			// ------ Send: Optional fields ------
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { operation: ['send'] } },
				options: [
					{
						displayName: 'Subject',
						name: 'subject',
						type: 'string',
						default: '',
						description: 'Email subject line (only used for the email channel)',
					},
					{
						displayName: 'Extra Data',
						name: 'data',
						type: 'json',
						default: '{}',
						description: 'Additional metadata to attach to the notification',
					},
				],
			},

			// ------ Get Status: Notification ID ------
			{
				displayName: 'Notification ID',
				name: 'notificationId',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. abc123-def456',
				description: 'The ID returned when the notification was sent',
				displayOptions: { show: { operation: ['getStatus'] } },
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const credentials = await this.getCredentials('onePingApi');
		const baseUrl = (credentials.apiUrl as string) || 'https://api.one-ping.com';

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;

				if (operation === 'send') {
					const message = this.getNodeParameter('message', i) as string;
					const channels = this.getNodeParameter('channels', i) as string[];
					const to = this.getNodeParameter('to', i) as string;
					const additionalFields = this.getNodeParameter('additionalFields', i) as {
						subject?: string;
						data?: string;
					};

					const body: Record<string, unknown> = { to, message, channels };

					if (additionalFields.subject) {
						body.subject = additionalFields.subject;
					}
					if (additionalFields.data) {
						try {
							body.data = JSON.parse(additionalFields.data);
						} catch {
							throw new NodeOperationError(
								this.getNode(),
								'Extra Data must be valid JSON',
								{ itemIndex: i },
							);
						}
					}

					const response = await this.helpers.httpRequest({
						method: 'POST',
						url: `${baseUrl}/send`,
						body,
						json: true,
					});

					returnData.push({ json: response });

				} else if (operation === 'getStatus') {
					const notificationId = this.getNodeParameter('notificationId', i) as string;

					const response = await this.helpers.httpRequest({
						method: 'GET',
						url: `${baseUrl}/send/status/${notificationId}`,
						json: true,
					});

					returnData.push({ json: response });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
