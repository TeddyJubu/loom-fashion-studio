import { useEffect } from "react";

const selector = '[role="dialog"][aria-modal="true"]';
const visible = (node) =>
  node.getClientRects().length > 0 &&
  getComputedStyle(node).visibility !== "hidden";
const controls = (dialog) =>
  [
    ...dialog.querySelectorAll(
      'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable="true"]',
    ),
  ].filter((node) => !node.disabled && node.tabIndex >= 0 && visible(node));

export function topDialog() {
  return [...document.querySelectorAll(selector)].filter(visible).at(-1);
}

// One focus scope for every modal, including dialogs opened above another one.
export function useDialogFocus() {
  useEffect(() => {
    let stack = [];
    // An async action can disable and blur its opener before a dialog mounts.
    const lastFocus = new WeakMap();
    const rememberFocus = (node) => {
      if (node instanceof HTMLElement && node !== document.body)
        lastFocus.set(node.closest(selector) || document, node);
    };
    rememberFocus(document.activeElement);
    const focusInside = (dialog) => {
      const first = controls(dialog)[0];
      if (!first) dialog.tabIndex = -1;
      (first || dialog).focus();
    };
    const sync = () => {
      const dialogs = [...document.querySelectorAll(selector)].filter(visible);
      const previous = stack.at(-1)?.node;
      let common = 0;
      while (stack[common]?.node === dialogs[common] && common < stack.length)
        common++;
      const removed = stack.splice(common);
      const added = dialogs.slice(common);
      const currentFocus = document.activeElement;
      // A replacement dialog may mount after the focused old button unmounts.
      // Keep the original page opener rather than recording the body as one.
      const returnTo =
        currentFocus !== document.body &&
        currentFocus?.isConnected &&
        !added.some((node) => node.contains(currentFocus))
          ? currentFocus
          : removed[0]?.opener || lastFocus.get(stack.at(-1)?.node || document);
      stack.push(
        ...added.map((node) => ({
          node,
          opener: returnTo,
        })),
      );
      const top = stack.at(-1)?.node;
      if (top === previous) {
        if (top && !top.contains(document.activeElement)) focusInside(top);
        return;
      }
      const opener = removed[0]?.opener;
      if (opener?.isConnected && (!top || top.contains(opener))) opener.focus();
      if (top && !top.contains(document.activeElement)) focusInside(top);
    };
    const keydown = (event) => {
      const dialog = stack.at(-1)?.node;
      if (!dialog || event.key !== "Tab") return;
      const items = controls(dialog);
      const index = items.indexOf(document.activeElement);
      if (
        !items.length ||
        (event.shiftKey ? index <= 0 : index < 0 || index === items.length - 1)
      ) {
        event.preventDefault();
        if (items.length) items[event.shiftKey ? items.length - 1 : 0].focus();
        else focusInside(dialog);
      }
    };
    const focusin = (event) => {
      const dialog = topDialog();
      if (dialog && !dialog.contains(event.target)) focusInside(dialog);
      else rememberFocus(event.target);
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-modal", "hidden"],
    });
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("focusin", focusin, true);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", focusin, true);
      const opener = stack[0]?.opener;
      if (opener?.isConnected) opener.focus();
    };
  }, []);
}
