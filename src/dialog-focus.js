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
    let restoreScroll;
    const syncScroll = (locked) => {
      if (locked && !restoreScroll) {
        const style = document.documentElement.style;
        const overflow = style.overflow;
        style.overflow = "hidden";
        restoreScroll = () => {
          style.overflow = overflow;
        };
      } else if (!locked && restoreScroll) {
        restoreScroll();
        restoreScroll = null;
      }
    };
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
      syncScroll(dialogs.length > 0);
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
        removed[0]?.opener ||
        lastFocus.get(stack.at(-1)?.node || document) ||
        (currentFocus !== document.body &&
        currentFocus?.isConnected &&
        !added.some((node) => node.contains(currentFocus))
          ? currentFocus
          : null);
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
    const activation = (event) => {
      // Some browsers do not focus buttons on pointer activation.
      const control = event.target.closest?.(
        'button,a[href],input,select,textarea,summary,[tabindex],[role="button"]',
      );
      if (control && !control.disabled) rememberFocus(control);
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
    document.addEventListener("click", activation, true);
    sync();
    return () => {
      observer.disconnect();
      syncScroll(false);
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", focusin, true);
      document.removeEventListener("click", activation, true);
      const opener = stack[0]?.opener;
      if (opener?.isConnected) opener.focus();
    };
  }, []);
}
