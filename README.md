# n8n-nodes-request-triage

Author: João Henriques

A community node and the workflows it belongs to. Inbound requests arrive as free text. An LLM classifies each one, Triage Validator checks the result, and the request is posted to a billing, technical or sales queue. Anything that fails the check goes to a person.

The node has no credentials. It reads `category`, `priority`, `customer_email`, `summary` and `confidence` from the incoming item, or from `output`, which is where the Basic LLM Chain puts them. Valid items leave on `Valid`, unchanged. Items that fail leave on `Needs review` with a `validationErrors` array, unless `If Invalid` is set to throw.

## Install the node

Self-hosted n8n. The package is not on npm. Build it, then link it into n8n's custom extensions folder, which is `~/.n8n/custom` by default.

```bash
npm install
npm run build
npm link

mkdir -p ~/.n8n/custom
cd ~/.n8n/custom
npm init -y
npm link n8n-nodes-request-triage
```

Restart n8n. To load the node from another directory, set `N8N_CUSTOM_EXTENSIONS` to that path. Separate several paths with `;`.

Loaded from a custom folder, the node type is `CUSTOM.triageValidator`.

## Import the workflows

Import in this order. n8n will not publish the main workflow until the sub-workflow is published. Credentials, placeholders and sample requests are in [workflows/README.md](workflows/README.md).

1. `workflows/notify-subworkflow.json`. Select the Telegram credential, set the chat id, save and publish.
2. `workflows/error-handler.json`. Select the Telegram credential, set the chat id, save and publish.
3. `workflows/inbound-request-triage.json`. Select the OpenAI credential and set the queue URLs. Then open `Needs human review - Notify (sub-workflow)` and select Notify again, and in workflow settings set the error workflow to "Error handler - alert on failure". The imported ids point at another instance.

`workflows/inbound-request-triage-custom-node.json` is the main workflow with Triage Validator in place of the IF node. Install the node before importing it, then re-select the sub-workflow and the error workflow the same way.

## Validator example

Input:

```json
{
  "output": {
    "category": "other",
    "priority": "high",
    "summary": "Customer was charged twice and asks for a refund.",
    "customer_email": "not-an-email",
    "confidence": 0.4
  }
}
```

Needs review output. A valid item is returned unchanged on the other output. `customer_email: null` would pass the email check.

```json
{
  "output": {
    "category": "other",
    "priority": "high",
    "summary": "Customer was charged twice and asks for a refund.",
    "customer_email": "not-an-email",
    "confidence": 0.4
  },
  "validationErrors": [
    "category \"other\" is not one of: billing, technical, sales",
    "customer_email must be a valid email address or null",
    "confidence 0.4 is below the threshold 0.7"
  ]
}
```

## Screenshots

![Workflow canvas](docs/workflow-canvas.png)

![Billing execution](docs/execution-billing.png)

## Checks

```bash
npm test
npm run lint
npm run build
```
