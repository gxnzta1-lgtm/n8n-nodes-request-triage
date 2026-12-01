# Inbound request triage (n8n)

Requests arrive by webhook as free text. An LLM classifies each one and extracts five fields, the output is validated, and the request is posted to the billing, technical or sales queue. Requests that fail validation go to a person. A separate error workflow sends an alert when an execution fails.

Built and tested on n8n 2.49.9. It uses only personal or free services: an OpenAI API key, a Telegram bot and webhook.site.

## Files

| File | What it is |
| --- | --- |
| `workflows/notify-subworkflow.json` | Sub-workflow with two inputs (`title`, `message`) that sends a Telegram message |
| `workflows/error-handler.json` | Error workflow: Error Trigger, then a Telegram alert |
| `workflows/inbound-request-triage.json` | Main workflow, 10 nodes and 3 sticky notes |
| `workflows/inbound-request-triage-custom-node.json` | The main workflow, with Triage Validator in place of the IF check |

The main workflow:

```
Receive request (webhook)
  -> Classify request (LLM)        + OpenAI model, Output schema (parser)
  -> Validate output
       true  -> Route by category -> Send to billing queue
                                  -> Send to technical queue
                                  -> Send to sales queue
       false -> Needs human review - Notify (sub-workflow)
```

## Credentials to create

Create these in n8n under Credentials before importing. None of them is stored in the JSON files.

1. OpenAI: your personal API key. Used by the `OpenAI model` node. The node is set to `gpt-5-mini`; pick any chat model your key can use.
2. Telegram: a bot token from @BotFather. Used by `Send notification (Telegram)` and `Send error alert (Telegram)`.

You also need two values that are not credentials:

- Your Telegram chat ID. Send any message to your bot, open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `message.chat.id`.
- A webhook.site URL. Open https://webhook.site and copy "Your unique URL".

## Import

Import in this order. n8n does not let you publish the main workflow until the sub-workflow is published.

For each file: create a new workflow, open the `...` menu, choose "Import from file" and select the JSON.

1. `notify-subworkflow.json`
   - Open `Send notification (Telegram)`, select your Telegram credential and replace `REPLACE_WITH_TELEGRAM_CHAT_ID`.
   - Save and publish.
2. `error-handler.json`
   - Open `Send error alert (Telegram)`, select your Telegram credential and replace `REPLACE_WITH_TELEGRAM_CHAT_ID`.
   - Save and publish. An error workflow only runs when it is published.
3. `inbound-request-triage.json`
   - `OpenAI model`: select your OpenAI credential.
   - `Send to billing queue`, `Send to technical queue`, `Send to sales queue`: replace `https://webhook.site/REPLACE-WITH-YOUR-WEBHOOK-SITE-ID` with your webhook.site URL. Keep the `?queue=...` part, it shows on webhook.site which route was taken.
   - `Needs human review - Notify (sub-workflow)`: the Workflow field already shows "Notify (sub-workflow)", but it points to an ID from another instance. Open the list and select it again. The `title` and `message` inputs stay filled in.
   - Workflow settings (`...` menu, Settings): set "Error workflow" to "Error handler - alert on failure". Same reason: the imported ID does not exist on your instance.
   - Save.

`inbound-request-triage-custom-node.json` is the same main workflow with the Triage Validator node in place of `Validate output`. Install the node first (see the repository README), then import this file and re-select the sub-workflow and the error workflow the same way. On the Needs review output the node adds `validationErrors`. A null `customer_email` is valid here; a present address that is not a valid email is not.

## Sample payload

```json
{
  "request_id": "REQ-1001",
  "from_name": "Marta Lindqvist",
  "from_email": "marta.lindqvist@example.com",
  "subject": "Charged twice for the March invoice",
  "message": "Hi, our card was charged twice for invoice INV-2031 on 3 March (EUR 249 each). Please refund the duplicate charge. Thanks, Marta"
}
```

For this request the LLM returns a JSON object like this one:

```json
{
  "category": "billing",
  "priority": "high",
  "summary": "Customer was charged twice for invoice INV-2031 and asks for a refund of the duplicate.",
  "customer_email": "marta.lindqvist@example.com",
  "confidence": 0.95
}
```

`category` is `billing`, `technical` or `sales`. `priority` is `low`, `medium` or `high`. `customer_email` is `null` when the request has no address. `Validate output` sends the request to human review when confidence is below 0.7, the category is not one of the three, or priority, summary or a valid email is missing.

## Run a test execution

Open the main workflow, open `Receive request (webhook)` and copy the Test URL (it contains `/webhook-test/`).

```bash
export N8N_WEBHOOK_URL="https://YOUR-INSTANCE.app.n8n.cloud/webhook-test/inbound-request-triage"
```

Click "Execute workflow" on the canvas, then run one of the commands below. In test mode the webhook listens for one request, so click "Execute workflow" again before each command. Each run follows one branch: the nodes on that branch turn green and the other branches stay grey.

Billing:

```bash
curl -X POST "$N8N_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "REQ-1001",
    "from_name": "Marta Lindqvist",
    "from_email": "marta.lindqvist@example.com",
    "subject": "Charged twice for the March invoice",
    "message": "Hi, our card was charged twice for invoice INV-2031 on 3 March (EUR 249 each). Please refund the duplicate charge. Thanks, Marta"
  }'
```

Technical:

```bash
curl -X POST "$N8N_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "REQ-1002",
    "from_name": "Daniel Okafor",
    "from_email": "daniel.okafor@example.org",
    "subject": "CSV export fails with error 500",
    "message": "Since this morning every CSV export from the Reports page fails with a 500 error. We tried Chrome and Firefox. Our month-end report is due tomorrow, so this is blocking us."
  }'
```

Sales:

```bash
curl -X POST "$N8N_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "REQ-1003",
    "from_name": "Sofia Brandt",
    "from_email": "sofia.brandt@example.net",
    "subject": "Quote for 40 seats on the Business plan",
    "message": "We are a team of 40 on the Starter plan. Could you send a quote for the Business plan with annual billing, and tell me if a demo is possible next week?"
  }'
```

Human review (vague request, no email address):

```bash
curl -X POST "$N8N_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "REQ-1004",
    "from_name": "",
    "from_email": "",
    "subject": "Following up",
    "message": "Hi, just following up on what we discussed last week. Can someone get back to me? Thanks"
  }'
```

The webhook answers `{"message":"Workflow was started"}` straight away. The routed request shows up on your webhook.site page, and the human review case arrives as a Telegram message.

## Production runs

Publish the main workflow and replace `/webhook-test/` with `/webhook/` in the URL. The production URL accepts requests at any time.

The error workflow does not run for test executions, only for production ones. To see an alert, publish the main workflow, change the URL of one queue node to an address that returns an error (for example a webhook.site URL with a wrong ID), publish again and send the matching request to the production URL. The node tries 3 times, 2 seconds apart, then the execution fails and Telegram receives the workflow name, the failed node, the error message and the execution link. Put the URL back afterwards.

## Design notes

- The parser rejects output that does not match the schema (wrong category, confidence outside 0 to 1). The LLM node retries up to 3 times, and if it still fails the error workflow sends an alert.
- `Validate output` handles output that is well formed but not safe to act on: low confidence or a missing email. Those requests go to a person and are never posted to a queue.
- `Route by category` has no fallback output because `Validate output` only lets the three known categories through.
- The three queue nodes and both Telegram nodes have Retry On Fail on: 3 tries, 2 seconds between tries.
- The destination URL is set in each queue node. Custom variables (`$vars`) need a Pro or Enterprise plan on n8n Cloud, and a Set node would take the main workflow past 10 nodes. In a real deployment each queue has its own endpoint anyway.
- The webhook has no authentication, to keep the test commands short. Before exposing it, set Authentication to Header Auth on `Receive request (webhook)`.
