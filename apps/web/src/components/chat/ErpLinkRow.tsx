import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadIssueLink } from "@t3tools/contracts/issue";
import { useGT } from "gt-react";
import { ClipboardListIcon, XIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";

import { ThreadDetailsControl } from "./ThreadDetailsControl";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

/** T3 cannot read a 360 ERP record, so its row opens it in the browser. */
export function ErpLinkRow({
  link,
  threadRef,
}: {
  link: ThreadIssueLink;
  threadRef: ScopedThreadRef;
}) {
  const gt = useGT();
  const canUnlink = useEnvironmentScope(threadRef.environmentId, AuthOrchestrationOperateScope);
  const unlink = useAtomCommand(threadEnvironment.unlinkIssue);
  const { tracker, host, scope, key } = link;
  return (
    <div className="group/erp-link relative flex w-full min-w-0 items-center">
      <ThreadDetailsControl
        part="row"
        className="pe-9"
        render={
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
          />
        }
      >
        <ClipboardListIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
        <span className={cn("min-w-0 truncate", THREAD_DETAILS_PANEL_LABEL_CLASS)}>
          {link.title}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {link.displayKey}
        </span>
      </ThreadDetailsControl>
      <span className="absolute end-1 flex opacity-0 group-focus-within/erp-link:opacity-100 group-hover/erp-link:opacity-100 pointer-coarse:opacity-100">
        <ThreadDetailsControl
          part="icon"
          disabled={!canUnlink}
          aria-label={gt`Unlink from thread`}
          onClick={(event) => {
            event.stopPropagation();
            void unlink({
              environmentId: threadRef.environmentId,
              input: { threadId: threadRef.threadId, tracker, host, scope, key },
            });
          }}
        >
          <XIcon aria-hidden className="size-3.5" />
        </ThreadDetailsControl>
      </span>
    </div>
  );
}
