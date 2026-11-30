import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act, useState } from "react";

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
  "Image",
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

const { createRoot } = await import("react-dom/client");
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

test("same-named saved images remain distinguishable without changing their IDs", async () => {
  const { StudioSelect } = await import("./studio-controls");
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  let selected = "second";
  function LogoPicker() {
    const [value, setValue] = useState(selected);
    return (
      <StudioSelect
        label="Brand logo"
        value={value}
        onValueChange={(next: string) => {
          selected = next;
          setValue(next);
        }}
      >
        <option value="">No logo</option>
        <option value="first" data-preview="/first.png">
          White top and slim jeans
        </option>
        <option value="second" data-preview="/second.png">
          White top and slim jeans
        </option>
      </StudioSelect>
    );
  }
  try {
    await act(async () => root.render(<LogoPicker />));
    const trigger = container.querySelector<HTMLElement>('[role="combobox"]')!;
    assert.match(
      trigger.textContent || "",
      /White top and slim jeans \(2 of 2\)/,
    );
    await act(async () => trigger.click());
    assert.deepEqual(
      [...container.querySelectorAll('[role="option"]')].map((item) =>
        item.textContent?.trim(),
      ),
      [
        "No logo",
        "White top and slim jeans (1 of 2)",
        "White top and slim jeans (2 of 2)",
      ],
    );
    assert.deepEqual(
      [...container.querySelectorAll('[role="option"] img')].map((item) =>
        item.getAttribute("src"),
      ),
      ["/first.png", "/second.png"],
    );
    const result = await actAsAgent([
      { ref: "Brand logo", action: "setValue", args: ["first"] },
    ]);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(selected, "first");
    assert.match(
      trigger.textContent || "",
      /White top and slim jeans \(1 of 2\)/,
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("placement popovers dismiss before the editor and Cancel keeps dirty text", async () => {
  const { CompositionEditor } = await import("./workflow-controls");
  const { StudioDialogHost } = await import("./studio-dialogs");
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  let closes = 0;
  const escape = async (target: Element) =>
    act(async () => {
      target.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
  try {
    await act(async () =>
      root.render(
        <>
          <StudioDialogHost />
          <CompositionEditor
            source={{ id: "fixture", title: "Jacket", url: "/fixture.png" }}
            assets={[]}
            initial={{}}
            busy={false}
            onSave={async () => {}}
            onError={() => {}}
            onClose={() => {
              closes++;
            }}
          />
        </>,
      ),
    );
    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-label="Choose text color"]',
    )!;
    await act(async () => {
      trigger.focus();
      trigger.click();
    });
    const area = container.querySelector<HTMLElement>(
      '[data-slot="color-picker-area"]',
    )!;
    assert.ok(
      area,
      "The actual placement editor must open its SDK color popover",
    );
    await escape(area);
    assert.equal(
      closes,
      0,
      "Escape in a nested color popover must not close the placement editor",
    );
    assert.equal(
      container.querySelector('[data-slot="popover-content"][data-open]'),
      null,
    );
    assert.equal(document.activeElement, trigger);
    await escape(trigger);
    assert.equal(closes, 1, "Escape in the clean editor still closes it");

    const textField = agent
      .snapshot()
      .find((item) => item.component === "input" && item.label === "Text");
    assert.ok(textField);
    const changed = await actAsAgent([
      { ref: textField.ref, action: "setValue", args: ["Keep this note"] },
    ]);
    assert.equal(changed.ok, true, JSON.stringify(changed));
    const input = container.querySelector<HTMLInputElement>(
      '.composition-controls input:not([type="hidden"])',
    )!;
    await act(async () => input.focus());
    await escape(input);
    const cancel = [
      ...container.querySelectorAll<HTMLButtonElement>(
        ".studio-confirm button",
      ),
    ].find((button) => button.textContent === "Cancel");
    assert.ok(cancel, "Dirty placement asks before discarding");
    await act(async () => cancel.click());
    assert.equal(closes, 1);
    assert.equal(input.value, "Keep this note");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("searchable choices show only matches and an honest empty state", async () => {
  const { StudioSelect } = await import("./studio-controls");
  const { readFileSync } = await import("node:fs");
  const stylesheet = document.head.appendChild(document.createElement("style"));
  stylesheet.textContent = readFileSync(
    new URL("./studio-controls.css", import.meta.url),
    "utf8",
  );
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  try {
    await act(async () =>
      root.render(
        <StudioSelect
          label="Art direction"
          value="Quiet luxury"
          onValueChange={() => {}}
        >
          {[
            "Quiet luxury",
            "Studio",
            "Modern magazine",
            "Streetwear",
            "Black and white",
            "35mm street",
            "Polaroid editorial",
            "E-commerce",
          ].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </StudioSelect>,
      ),
    );
    await act(async () =>
      container.querySelector<HTMLElement>('[role="combobox"]')!.click(),
    );
    const queried = await actAsAgent([
      { ref: "Art direction", action: "setQuery", args: ["Polaroid"] },
    ]);
    assert.equal(queried.ok, true, JSON.stringify(queried));
    const visible = () =>
      [...container.querySelectorAll<HTMLElement>('[role="option"]')]
        .filter((option) => getComputedStyle(option).display !== "none")
        .map((option) => option.textContent?.trim());
    assert.deepEqual(visible(), ["Polaroid editorial"]);
    assert.equal(
      (
        await actAsAgent([
          {
            ref: "Art direction",
            action: "setQuery",
            args: ["no matching style"],
          },
        ])
      ).ok,
      true,
    );
    assert.deepEqual(visible(), []);
    assert.match(container.textContent || "", /No matching choices/);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    stylesheet.remove();
  }
});

test("SDK confirmations cancel safely and issue dialogs return the edited note", async () => {
  const { StudioDialogHost, confirmAction, requestText } = await import(
    "./studio-dialogs"
  );
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  try {
    await act(async () => root.render(<StudioDialogHost />));
    let confirmation: Promise<boolean>;
    await act(async () => {
      confirmation = confirmAction(
        "Delete this image? Saved packs keep their copies.",
      );
    });
    const dialog = document.querySelector('[role="alertdialog"]');
    assert.ok(dialog);
    assert.match(dialog.textContent || "", /Saved packs keep their copies/);
    const cancel = [...dialog.querySelectorAll("button")].find(
      (button) => button.textContent === "Cancel",
    )!;
    await act(async () => cancel.click());
    assert.equal(await confirmation!, false);
    let note: Promise<string | null>;
    await act(async () => {
      note = requestText("Describe the image issue");
    });
    const report = "The cuff needs a seam. ".repeat(70).trim();
    const reportField = document.querySelector("textarea")!;
    assert.ok(
      reportField.maxLength < 0 || reportField.maxLength >= report.length,
      "The browser must accept a valid report longer than 1,000 characters without truncation",
    );
    const changed = await actAsAgent([
      {
        ref: "Describe what needs fixing",
        action: "setValue",
        args: [report],
      },
    ]);
    assert.equal(changed.ok, true, JSON.stringify(changed));
    await act(async () =>
      document
        .querySelector('[role="dialog"] form')!
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    assert.equal(await note!, report);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

test("studio choices preserve controlled values, keyboard changes and agent actions", async () => {
  const { StudioSelect, StudioCheckbox, StudioSlider } = await import(
    "./studio-controls"
  );
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  function Choices() {
    const [source, setSource] = useState("");
    const [checked, setChecked] = useState(false);
    const [position, setPosition] = useState(30);
    return (
      <>
        <StudioSelect
          label="Source photo"
          value={source}
          onValueChange={setSource}
        >
          <option value="">No photo</option>
          <>
            <option value="jacket">Blue jacket</option>
            <option value="missing" disabled>
              Unavailable photo
            </option>
          </>
        </StudioSelect>
        <label>
          <StudioCheckbox checked={checked} onCheckedChange={setChecked} />
          Protect garment
        </label>
        <StudioSlider
          label="Artwork position"
          min={0}
          max={100}
          value={position}
          onValueChange={setPosition}
        />
        <output>{JSON.stringify({ source, checked, position })}</output>
      </>
    );
  }
  try {
    await act(async () => root.render(<Choices />));
    assert.equal(container.querySelector("select"), null);
    assert.match(
      container.querySelector('[role="combobox"]')?.textContent || "",
      /No photo/,
    );
    const selected = await actAsAgent([
      { ref: "Source photo", action: "setValue", args: ["jacket"] },
    ]);
    assert.equal(selected.ok, true, JSON.stringify(selected));
    assert.match(
      container.querySelector('[role="combobox"]')?.textContent || "",
      /Blue jacket/,
    );
    const checkbox = container.querySelector<HTMLElement>('[role="checkbox"]')!;
    await act(async () => checkbox.click());
    assert.equal(checkbox.getAttribute("aria-checked"), "true");
    const thumb = container.querySelector<HTMLElement>('[role="slider"]')!;
    await act(async () => {
      thumb.focus();
      thumb.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });
    assert.match(
      container.querySelector("output")?.textContent || "",
      /"position":31/,
    );
    const source = agent
      .snapshot()
      .find((entry) => entry.label === "Source photo");
    const empty = source?.items?.find((item) => item.label === "No photo");
    assert.ok(empty);
    assert.equal(
      (
        await actAsAgent([
          { ref: "Source photo", action: "setValue", args: [empty.value] },
        ])
      ).ok,
      true,
    );
    assert.match(
      container.querySelector("output")?.textContent || "",
      /"source":""/,
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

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
    assert.match(container.textContent || "", /Save or copy any unsaved work/);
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
