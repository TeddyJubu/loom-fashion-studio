import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
});
for (const name of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "Element",
  "Node",
  "NodeFilter",
  "Event",
  "CustomEvent",
  "MouseEvent",
  "KeyboardEvent",
  "FocusEvent",
  "MutationObserver",
  "HTMLInputElement",
  "HTMLButtonElement",
  "HTMLFormElement",
  "HTMLTextAreaElement",
  "HTMLLabelElement",
  "DOMRect",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
] as const) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: dom.window[name],
  });
}
Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  __UI_SDK_STRICT__: true,
});
for (const name of Object.getOwnPropertyNames(dom.window).filter((name) =>
  /^(HTML|SVG)|^(Window|Document|DocumentFragment|ShadowRoot|AbortController|AbortSignal|DOMException)$/.test(
    name,
  ),
)) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: (dom.window as unknown as Record<string, unknown>)[name],
  });
}
Object.assign(Element.prototype, {
  getAnimations: () => [],
  scrollIntoView() {},
  checkVisibility: () => true,
  getClientRects: () => [],
});
Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
Object.assign(globalThis, {
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
});
Object.assign(document, {
  elementFromPoint: () => null,
  elementsFromPoint: () => [],
});
Object.assign(dom.window, {
  matchMedia: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
});

const { createAgent } = await import("@ui-sdk/react/agent");
const { StudioModes, DesignBrief } = await import("./studio-elements");
const { Button } = await import("./components/ui/button");
const { Input } = await import("@ui-sdk/react/input");
let approved = false;
const agent = createAgent({ allow: (step) => !step.confirm || approved });
async function actAsAgent(steps: Parameters<typeof agent.act>[0]["steps"]) {
  // The bridge waits for React commits; wrapping that wait in act would batch them away.
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  try {
    return await agent.act({ steps });
  } finally {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  }
}
const Icon = () => <svg aria-hidden="true" />;

test("an assistant chunk failure preserves edits and gives safe reload guidance", async () => {
  const { StudioAssistantHost } = await import("./assistant-loader");
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container, { onCaughtError() {} });
  let attempts = 0;
  const load = async () => {
    attempts++;
    throw new Error("Cached offline chunk");
  };
  function Studio() {
    const [open, setOpen] = useState(true);
    return (
      <>
        <input
          aria-label="Unsaved studio title"
          defaultValue="Keep my jacket notes"
        />
        <StudioAssistantHost open={open} onOpenChange={setOpen} load={load} />
      </>
    );
  }
  try {
    await act(async () => root.render(<Studio />));
    assert.equal(
      container.querySelector("input")?.value,
      "Keep my jacket notes",
    );
    assert.match(container.textContent || "", /assistant could not load/);
    assert.match(container.textContent || "", /Save your edits, then refresh/);
    const dismiss = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "Dismiss",
    );
    assert.ok(dismiss);
    await act(async () => dismiss.click());
    assert.equal(
      container.querySelector('[aria-label="Assistant unavailable"]'),
      null,
    );
    assert.equal(attempts, 1);
    assert.equal(
      container.querySelector("input")?.value,
      "Keep my jacket notes",
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("pasted images cannot silently become unused brief attachments", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  let submitted = false;
  try {
    await act(async () =>
      root.render(
        <DesignBrief
          value="Summer jacket"
          onChange={() => {}}
          onContinue={() => {
            submitted = true;
          }}
          onAttach={() => {}}
          onTour={() => {}}
          hasReference={false}
        />,
      ),
    );
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: { items: [{ kind: "file" }] },
    });
    await act(async () =>
      container.querySelector("textarea")!.dispatchEvent(event),
    );
    assert.equal(event.defaultPrevented, true);
    assert.match(
      container.querySelector('[role="status"]')?.textContent || "",
      /Use Add reference/,
    );
    assert.equal(submitted, false);
    assert.equal(container.querySelector("textarea")?.value, "Summer jacket");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("UI SDK modes keep keyboard selection, app state and agent choices in sync", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  function Studio() {
    const [mode, setMode] = useState("mockup");
    return (
      <>
        <StudioModes
          modes={{
            mockup: { name: "Mockup", icon: Icon },
            cad: { name: "Technical flat", icon: Icon },
            fabric: { name: "Fabric", icon: Icon },
          }}
          value={mode}
          onChange={setMode}
        />
        <output>{mode}</output>
      </>
    );
  }
  try {
    await act(async () => root.render(<Studio />));
    const radios = [
      ...container.querySelectorAll<HTMLElement>('[role="radio"]'),
    ];
    assert.equal(radios.length, 3);
    assert.equal(radios.filter((radio) => radio.tabIndex === 0).length, 1);
    await act(async () => {
      radios[0].focus();
      radios[0].dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });
    assert.equal(container.querySelector("output")?.textContent, "cad");
    assert.equal(radios[1].getAttribute("aria-checked"), "true");
    await act(async () => {
      radios[1].dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
      );
    });
    assert.equal(container.querySelector("output")?.textContent, "mockup");
    const snapshot = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of snapshot)
      assert.ok(entry.label, `${entry.component} has no accessible name`);
    const control = snapshot.find((entry) => entry.label === "Design mode");
    assert.ok(control);
    const choice = control.items?.find((item) => item.label === "Fabric");
    assert.ok(choice, JSON.stringify(control));
    const result = await actAsAgent([
      { ref: control.ref, action: "setValue", args: [choice.value] },
    ]);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(container.querySelector("output")?.textContent, "fabric");
    assert.equal(radios[2].getAttribute("aria-checked"), "true");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("agent field changes update controlled state and paid buttons need explicit approval", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  let calls = 0;
  function Studio() {
    const [value, setValue] = useState("Original brief");
    return (
      <>
        <label>
          Design title
          <Input value={value} onValueChange={setValue} />
        </label>
        <output>{value}</output>
        <Button
          data-agent-confirm="Reserves provider allowance"
          onClick={() => {
            calls++;
          }}
        >
          Generate design
        </Button>
      </>
    );
  }
  try {
    await act(async () => root.render(<Studio />));
    const snapshot = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of snapshot)
      assert.ok(entry.label, `${entry.component} has no accessible name`);
    assert.ok(snapshot.some((entry) => entry.label === "Design title"));
    assert.ok(snapshot.some((entry) => entry.label === "Generate design"));
    const changed = await actAsAgent([
      { ref: "Design title", action: "setValue", args: ["Summer capsule"] },
    ]);
    assert.equal(changed.ok, true, JSON.stringify(changed));
    assert.equal(
      container.querySelector("output")?.textContent,
      "Summer capsule",
    );
    const steps = [{ ref: "Generate design", action: "press" }];
    assert.equal((await actAsAgent(steps)).ok, false);
    assert.equal(calls, 0);
    approved = true;
    assert.equal((await actAsAgent(steps)).ok, true);
    assert.equal(calls, 1);
  } finally {
    approved = false;
    await act(async () => root.unmount());
    container.remove();
  }
});
