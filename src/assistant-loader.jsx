import React from "react";
import { Button } from "./components/ui/button";

const loadAssistant = () => import("./studio-assistant");
const lazyAssistant = (load) =>
  React.lazy(() =>
    load().then((module) => ({ default: module.StudioAssistant })),
  );

export class StudioAssistantHost extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      failed: false,
      Assistant: lazyAssistant(props.load || loadAssistant),
    };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { load, ...props } = this.props;
    const { Assistant, failed } = this.state;
    if (failed)
      return props.open ? (
        <aside
          className="assistant-load-error ai-surface"
          role="status"
          aria-label="Assistant unavailable"
        >
          <strong>The assistant could not load.</strong>
          <p>
            Your studio and unsaved work are still here. No question was sent.
            Save or copy any unsaved work before refreshing the page to load the
            assistant.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                props.onOpenChange(false);
                document.getElementById("bloom-assistant-launcher")?.focus();
              }}
            >
              Dismiss
            </Button>
          </div>
        </aside>
      ) : null;
    return (
      <React.Suspense
        fallback={
          <div className="toast" role="status">
            Opening your studio partner…
          </div>
        }
      >
        <Assistant {...props} />
      </React.Suspense>
    );
  }
}
