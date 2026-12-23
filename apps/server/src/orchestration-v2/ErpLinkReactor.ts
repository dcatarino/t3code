/**
 * Keeps the 360 ERP record a thread is about: the links in the first message that has any are
 * stored on the thread as issue links. Later messages add nothing while one is linked.
 *
 * @module orchestration-v2/ErpLinkReactor
 */
import { IssueTrackerKind } from "@t3tools/contracts/issue";
import type { OrchestrationV2DomainEvent } from "@t3tools/contracts/orchestrationV2";
import { ERP_NAME, ERP_TRACKER, findErpLinks } from "@t3tools/shared/erpLinks";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";

import { forkParked } from "../serverActivation.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ThreadIssueService from "./ThreadIssueService.ts";

const tracker = IssueTrackerKind.make(ERP_TRACKER);

export const make = Effect.gen(function* () {
  const engine = yield* Orchestrator.OrchestratorV2;
  const threadIssues = yield* ThreadIssueService.ThreadIssueService;

  // Runs for every domain event, token deltas included; most return before reading anything.
  const handle = Effect.fnUntraced(
    function* (event: OrchestrationV2DomainEvent) {
      if (event.type !== "message.updated") return;
      const message = event.payload;
      if (message.role !== "user" || message.notification || message.delegatedCompletion) return;
      const links = findErpLinks(message.text);
      if (links.length === 0) return;
      const thread = yield* engine.getThreadShell(event.threadId);
      if (
        thread === null ||
        thread.lineage.relationshipToParent === "subagent" ||
        thread.issues?.some((issue) => issue.tracker === tracker)
      ) {
        return;
      }
      for (const { host, key, url, displayKey, title } of links) {
        yield* threadIssues.link({
          threadId: thread.id,
          ref: { projectId: thread.projectId, tracker, host, scope: ERP_NAME, key },
          url,
          displayKey,
          title,
          source: "agent",
        });
      }
    },
    (effect, event) =>
      effect.pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("linking a 360 ERP record failed", { threadId: event.threadId, cause }),
        ),
      ),
  );

  const start = Effect.fn("ErpLinkReactor.start")(function* () {
    yield* forkParked(
      Stream.runForEach(engine.streamDomainEvents, handle).pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("360 ERP link event stream failed", { cause }),
        ),
      ),
    );
  });

  return { start, handle };
});
