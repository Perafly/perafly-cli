/** The API's error body (RFC 9457). `code` is the stable part: branch on it, not on `title` */
export interface Problem {
    status: number;
    code: string;
    type?: string;
    title?: string;
    detail?: string;
    instance?: string;
    requestId?: string;
    /** Path of the rejected field on `validation_error` (`features[2].title`) */
    field?: string;
    /** The limit that was reached on `plan_limit_*` and `role_limit` */
    limit?: number;
    [extra: string]: unknown;
}

/**
 * Every failed request throws this. `status` is 0 when the request never got an answer (`code: "network_error"`).
 *
 * ```ts
 * try { await posts.update(id, data) }
 * catch (error) { if (error instanceof PeraflyError && error.code === "validation_error") show(error.field) }
 * ```
 */
export class PeraflyError extends Error {
    override readonly name = "PeraflyError";
    readonly status: number;
    readonly code: string;
    readonly field: string | undefined;
    readonly detail: string | undefined;
    readonly requestId: string | undefined;
    /** Seconds to wait before trying again (429) */
    readonly retryAfter: number | undefined;
    readonly problem: Problem;

    constructor(problem: Problem, retryAfter?: number, cause?: unknown) {
        super(problem.detail ? `${problem.title || problem.code}: ${problem.detail}` : problem.title || problem.code, cause === undefined ? undefined : { cause });
        this.status = problem.status;
        this.code = problem.code;
        this.field = typeof problem.field === "string" ? problem.field : undefined;
        this.detail = typeof problem.detail === "string" ? problem.detail : undefined;
        this.requestId = typeof problem.requestId === "string" ? problem.requestId : undefined;
        this.retryAfter = retryAfter;
        this.problem = problem;
    }
}

/** `true` for a Perafly error, optionally with one of the given codes */
export const isPeraflyError = (error: unknown, ...codes: string[]): error is PeraflyError =>
    error instanceof PeraflyError && (codes.length === 0 || codes.includes(error.code));
