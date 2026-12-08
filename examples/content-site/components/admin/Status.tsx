import type { RecordStatus } from "@perafly/site";

const LABEL: Record<RecordStatus, string> = { draft: "Draft", published: "Published", changed: "Published, with unpublished changes" };

/** A record's place between draft and published; nothing in a collection without drafts */
export function Status({ status }: { status: RecordStatus | undefined }) {
    if (!status) return null;
    return <span className={`status status-${status}`}>{LABEL[status]}</span>;
}
