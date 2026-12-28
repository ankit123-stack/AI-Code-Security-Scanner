export const parsePositiveIntId = (rawId) => {
    if (typeof rawId !== "string" || !/^\d+$/.test(rawId)) {
        return null;
    }
    const parsed = Number(rawId);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        return null;
    }
    return parsed;
};

export const VALID_SEVERITIES = new Set(["Error", "Warning", "Info"]);
export const VALID_FINDING_STATUSES = new Set(["Open", "Resolved", "Ignored"]);
