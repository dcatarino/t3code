/** Links to records in 360 ERP's own Odoo, kept on a thread as issue links of this tracker. */
export const ERP_TRACKER = "odoo";
export const ERP_NAME = "360 ERP";

// Customer databases live on other 360erp hosts and are not the thread's task.
const ERP_HOSTS = new Set([
  "www.360erp.com",
  "360erp.com",
  "odoo.internal.360erp.eu",
  "odoo.360erp.eu",
]);
const RECORD_LABELS: Partial<Record<string, string>> = {
  tasks: "Task",
  "all-tasks": "Task",
  "my-tasks": "Task",
  "project.task": "Task",
  "my-tickets": "Ticket",
  "helpdesk.ticket": "Ticket",
  "helpdesk.development.request": "Development request",
  message: "Message",
};
const MAX_LINKS = 5;

export interface ErpLink {
  readonly host: string;
  readonly key: string;
  readonly displayKey: string;
  readonly title: string;
  readonly url: string;
}

function parseErpLink(raw: string): ErpLink | null {
  if (!URL.canParse(raw)) return null;
  const { host, origin, pathname } = new URL(raw);
  if (!ERP_HOSTS.has(host)) return null;
  const path = pathname.replace(/\/+$/, "");
  const record = /^\/(?:odoo\/(?:.+\/)?|mail\/)([^/]+)\/(\d+)$/.exec(path);
  if (record === null) return null;
  const [, kind, id] = record;
  const label = RECORD_LABELS[kind!];
  return {
    host,
    key: `${label?.toLowerCase().replaceAll(" ", "-") ?? kind}/${id}`,
    displayKey: `#${id}`,
    title: label === undefined ? ERP_NAME : `${ERP_NAME} ${label.toLowerCase()}`,
    // The query and hash only hold view state, and can hold access tokens.
    url: `${origin}${path}`,
  };
}

/** The distinct records `text` links to, in the order it names them. */
export function findErpLinks(text: string): ReadonlyArray<ErpLink> {
  const links = new Map<string, ErpLink>();
  for (const [raw] of text.matchAll(/https:\/\/[^\s"'<>()[\]`\\]+/gi)) {
    const link = parseErpLink(raw.replace(/[.,;:!?*_]+$/, ""));
    if (link !== null && !links.has(link.key)) links.set(link.key, link);
    if (links.size === MAX_LINKS) break;
  }
  return [...links.values()];
}
