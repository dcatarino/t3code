import { useAtomMount } from "@effect/atom-react";
import { presentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  layoutThreadLineageMap,
  type ThreadLineageMapNode,
} from "@t3tools/client-runtime/state/thread-relationships";
import { hasUnseenPermissionDenial } from "@t3tools/client-runtime/state/thread-settled";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { part, plural, useGT, useMessages } from "gt-react";
import { CheckIcon } from "lucide-react";
import { useRef, type RefObject } from "react";

import { useArchivedThreadSnapshots } from "../../lib/archivedThreadsState";
import { cn } from "../../lib/utils";
import { useQuietThreadShells } from "../../state/entities";
import { threadFamilies } from "../../state/threads";
import { textDirection } from "../../textDirection";
import type { SidebarThreadSummary } from "../../types";
import { resolveThreadStatusPill } from "../Sidebar.logic";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Spinner } from "../ui/spinner";
import { threadRelationshipStatusLabel } from "./ThreadRelationshipIcon";

const CARD_WIDTH = 184;
const CARD_HEIGHT = 80;
const COLUMN_STEP = CARD_WIDTH + 36;
const ROW_STEP = CARD_HEIGHT + 12;

/** A map of every thread that shares forks with the one it opens on. Reads the family only while open. */
export function ThreadLineageMapDialog({
  threadRef,
  open,
  onOpenChange,
  onOpenThread,
}: {
  threadRef: ScopedThreadRef;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenThread: (threadId: ThreadId) => void;
}) {
  const currentRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup
        className="sm:w-fit sm:min-w-md sm:max-w-[min(80rem,100%)]"
        // Focus also scrolls the current thread into view on a large map.
        initialFocus={currentRef}
      >
        <ThreadLineageMap
          threadRef={threadRef}
          currentRef={currentRef}
          onOpenThread={(threadId) => {
            onOpenChange(false);
            onOpenThread(threadId);
          }}
        />
      </DialogPopup>
    </Dialog>
  );
}

function ThreadLineageMap({
  threadRef,
  currentRef,
  onOpenThread,
}: {
  threadRef: ScopedThreadRef;
  currentRef: RefObject<HTMLButtonElement | null>;
  onOpenThread: (threadId: ThreadId) => void;
}) {
  const gt = useGT();
  const { environmentId, threadId } = threadRef;
  // The shell leaves out threads settled a while ago; the family read brings them in.
  useAtomMount(threadFamilies.mountAtom(environmentId, threadId, "lineage-map"));
  const shells = useQuietThreadShells();
  const archived = useArchivedThreadSnapshots([environmentId]);
  const nodes = layoutThreadLineageMap(
    [
      ...shells.filter((thread) => thread.environmentId === environmentId),
      ...archived.snapshots
        .filter((entry) => entry.environmentId === environmentId)
        .flatMap(({ snapshot }) =>
          snapshot.threads.map((thread) => presentThreadShell(environmentId, thread)),
        ),
    ],
    threadId,
  );
  const nodeById = new Map(nodes.map((node) => [node.thread.id, node]));
  const width = Math.max(0, ...nodes.map((node) => node.column)) * COLUMN_STEP + CARD_WIDTH;
  const height = Math.max(0, ...nodes.map((node) => node.row)) * ROW_STEP + CARD_HEIGHT;
  const count = nodes.length;
  const settledCount = nodes.filter(({ thread }) => thread.settledOverride === "settled").length;

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {gt({ context: "thread details section: parent and child agents" })`Lineage`}
        </DialogTitle>
        <DialogDescription>
          {count === 0 ? (
            <Spinner size="xs" />
          ) : (
            gt`${plural({ count }, { one: part`${{ count }} thread`, other: part`${{ count }} threads` })} · ${{ settledCount }} settled`
          )}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <ol className="relative" style={{ width, height }}>
          <svg
            aria-hidden
            width={width}
            height={height}
            fill="none"
            className="pointer-events-none absolute inset-0 stroke-muted-foreground/40"
          >
            {nodes.map((node) => {
              const parent =
                node.parentThreadId === null ? undefined : nodeById.get(node.parentThreadId);
              return parent ? <path key={node.thread.id} d={connectorPath(parent, node)} /> : null;
            })}
          </svg>
          {nodes.map((node) => (
            <li
              key={node.thread.id}
              className="absolute"
              style={{
                left: node.column * COLUMN_STEP,
                top: node.row * ROW_STEP,
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
              }}
            >
              <ThreadLineageCard
                node={node}
                ref={node.thread.id === threadId ? currentRef : undefined}
                current={node.thread.id === threadId}
                onOpen={() => onOpenThread(node.thread.id)}
              />
            </li>
          ))}
        </ol>
      </DialogPanel>
    </>
  );
}

function connectorPath(
  parent: ThreadLineageMapNode<SidebarThreadSummary>,
  child: ThreadLineageMapNode<SidebarThreadSummary>,
) {
  const startX = parent.column * COLUMN_STEP + CARD_WIDTH;
  const startY = parent.row * ROW_STEP + CARD_HEIGHT / 2;
  const endX = child.column * COLUMN_STEP;
  const endY = child.row * ROW_STEP + CARD_HEIGHT / 2;
  const middleX = (startX + endX) / 2;
  return `M${startX} ${startY}C${middleX} ${startY} ${middleX} ${endY} ${endX} ${endY}`;
}

function ThreadLineageCard({
  node: { thread, number },
  ref,
  current,
  onOpen,
}: {
  node: ThreadLineageMapNode<SidebarThreadSummary>;
  ref: RefObject<HTMLButtonElement | null> | undefined;
  current: boolean;
  onOpen: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const archived = thread.archivedAt !== null;
  const settled = thread.settledOverride === "settled";
  const closed = archived || settled;
  // Read or not, a finished thread is Done here; only blocked tool calls depend on the visit.
  const pill = closed
    ? null
    : resolveThreadStatusPill({
        thread: hasUnseenPermissionDenial(thread) ? thread : { ...thread, lastVisitedAt: null },
      });
  const status = thread.source.activityRunStatus ?? thread.source.status;
  const label = archived
    ? gt({ context: "thread status" })`Archived`
    : settled
      ? gt({ context: "thread status" })`Settled`
      : pill
        ? m(pill.label)
        : threadRelationshipStatusLabel(status, m);
  const done = !closed && pill === null && status === "completed";
  return (
    <button
      ref={ref}
      type="button"
      aria-current={current || undefined}
      onClick={onOpen}
      className={cn(
        "flex size-full scroll-m-6 cursor-pointer flex-col justify-between rounded-lg border bg-card p-2.5 text-left outline-none hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        current &&
          "border-foreground/70 ring-1 ring-inset ring-foreground/70 hover:border-foreground/70",
      )}
    >
      <span
        className={cn(
          "line-clamp-2 text-xs leading-4 font-medium wrap-anywhere",
          closed && !current && "font-normal text-muted-foreground",
        )}
        dir={textDirection(thread.title)}
      >
        {thread.title}
      </span>
      <span className="flex w-full items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span className="rounded-md bg-muted px-1.5 py-0.5 leading-none font-medium tabular-nums">
          {number}
        </span>
        <span
          className={cn(
            "flex min-w-0 items-center gap-1.5",
            pill?.colorClass,
            done && "text-success-foreground",
          )}
        >
          {settled && !archived ? (
            <CheckIcon aria-hidden className="size-3 shrink-0" />
          ) : pill || done ? (
            <span
              aria-hidden
              className={cn("size-1.5 shrink-0 rounded-full", pill?.dotClass ?? "bg-success")}
            />
          ) : null}
          <span className="truncate">{label}</span>
        </span>
      </span>
    </button>
  );
}
