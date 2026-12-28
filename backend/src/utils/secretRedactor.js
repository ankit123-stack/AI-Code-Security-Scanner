/**
 * Regex-based secret redaction utility.
 * Strips credentials, API keys, JWTs, private keys, and connection strings
 * before outbound LLM API calls.
 */
const SECRET_PATTERNS = [
    {
        name: "private_key_block",
        regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
        replacement: "[REDACTED_PRIVATE_KEY]",
    },
    {
        name: "connection_string",
        regex: /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s'"`]+:)([^@\s'"`]+)(@)/gi,
        replacement: "$1[REDACTED_PASSWORD]$3",
    },
    {
        name: "jwt_token",
        regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
        replacement: "[REDACTED_JWT]",
    },
    {
        name: "openai_or_openrouter_key",
        regex: /\bsk-(?:or-v1-|proj-)?[A-Za-z0-9_-]{20,}\b/g,
        replacement: "[REDACTED_API_KEY]",
    },
    {
        name: "google_api_key",
        regex: /\b(?:AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z_-]{20,})\b/g,
        replacement: "[REDACTED_GOOGLE_API_KEY]",
    },
    {
        name: "aws_access_key",
        regex: /\bAKIA[0-9A-Z]{16}\b/g,
        replacement: "[REDACTED_AWS_KEY]",
    },
    {
        name: "github_token",
        regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
        replacement: "[REDACTED_GITHUB_TOKEN]",
    },
    {
        name: "bearer_token",
        regex: /\b(Bearer\s+)[A-Za-z0-9._~+/-]{16,}=*/gi,
        replacement: "$1[REDACTED_TOKEN]",
    },
    {
        name: "generic_secret_assignment",
        regex: /\b((?:password|passwd|pwd|secret|api_?key|access_?token|auth_?token|client_?secret|jwt_?secret|db_?pass(?:word)?|private_?key)\s*[:=]\s*)(["'`])([^"'`\r\n]{4,})\2/gi,
        replacement: "$1$2[REDACTED_SECRET]$2",
    },
];

/**
 * Redact detected secrets from arbitrary text and return both the sanitized
 * string and the total count of replacements applied.
 */
export const redactSecretsWithCount = (input) => {
    if (typeof input !== "string" || input.length === 0) {
        return { redactedText: input ?? "", redactionCount: 0 };
    }

    let redactedText = input;
    let redactionCount = 0;

    for (const pattern of SECRET_PATTERNS) {
        pattern.regex.lastIndex = 0;
        redactedText = redactedText.replace(pattern.regex, (...args) => {
            redactionCount += 1;
            const fullMatch = args[0];
            if (typeof pattern.replacement === "string") {
                return fullMatch.replace(
                    new RegExp(pattern.regex.source, pattern.regex.flags.replace("g", "")),
                    pattern.replacement
                );
            }
            return "[REDACTED]";
        });
    }

    return { redactedText, redactionCount };
};

/**
 * Convenience wrapper returning only the redacted string.
 */
export const redactSecrets = (input) =>
    redactSecretsWithCount(input).redactedText;
