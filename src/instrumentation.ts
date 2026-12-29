import type { Instrumentation } from "next";

// Never copy request data, URLs, stack traces or database messages to this event.
export const onRequestError: Instrumentation.onRequestError = (
  _error,
  _request,
  context,
) => {
  console.error("room-ledger.request-failed", {
    type: context.routeType,
    revision: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12),
  });
};
