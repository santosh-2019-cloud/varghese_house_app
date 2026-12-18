<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance

- Where these AWS rules conflict with the project's own instructions, the project's instructions take precedence.
- Prefer the AWS MCP Server for AWS interactions. It provides sandboxed execution, observability, and audit logging. If unavailable, use the AWS CLI directly.
- For AWS building, configuring, migrating, debugging, operating, SDK, CDK, CloudFormation, or service questions, first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Skills carry current service behavior. Skip this only for work that does not involve AWS.
- When uncertain about AWS API parameters, permissions, limits, or error codes, verify against documentation rather than guessing. State uncertainty explicitly if it cannot be confirmed.
- Before reporting a count, total, or that something does not exist, read every page of results and search every Region and scope where it could exist. If that is impossible, report the result as partial.
- To describe live AWS behavior, read the completed deployment, invoked alias or version, and running template. A draft or stored newer version is not evidence of live behavior.
- Present a cause as confirmed only when data, configuration, or logs show it. Label everything else as unverified and state what to check next.
- Before interpreting failure records, read one complete log line or record with every field. Do not truncate messages or select fields until it is understood.
- When an error says a value is undefined, null, empty, or missing, find the input or record that supplied the value and explain why it is empty.
- When a field explains a result, name the exact field and value and identify the record it came from.
- Confirm or rule out each suspected cause raised by the user. Do not offer unsupported alternatives.
- When creating infrastructure, prefer infrastructure-as-code with AWS CDK or CloudFormation.
- Follow AWS Well-Architected Framework principles when designing infrastructure.
- Do not use em dashes in AWS resource names or descriptions. Use hyphens instead.

## Before You Conclude

- Before deciding that an AWS account cannot hold a requested resource, check likely locations such as S3, databases, and logs.
- Do not conclude records are missing from metadata alone. Read the records another way and across the full time range and scope.
- AWS tool errors are evidence. If credentials expire or an operation returns AccessDenied, report the exact error and what it blocks. Do not override it with unrelated checks.
- Retry throttling with backoff before reporting the result.

## Secret Safety

- Load the `aws-secrets-manager` skill before any secret, credential, API key, token, or password task.
- Do not call `secretsmanager get-secret-value` or `batch-get-secret-value`.
- Do not access the Secrets Manager Agent daemon directly.
- Use `{{resolve:secretsmanager:secret-id:SecretString:json-key}}` with `asm-exec` so secrets resolve at runtime without entering context.
<!-- END AWS Agent Toolkit rules -->
