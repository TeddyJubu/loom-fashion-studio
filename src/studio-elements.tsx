import { useState, type ComponentType, type ReactNode } from "react";
import { ArrowRight, Paperclip, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  PromptInput,
  PromptInputBody,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputTools,
  PromptInputButton,
} from "@/components/ai-elements/prompt-input";

export function StudioModes({
  modes,
  value,
  onChange,
}: {
  modes: Record<
    string,
    { name: string; icon: ComponentType<{ size?: number }> }
  >;
  value: string;
  onChange: (mode: string) => void;
}) {
  return (
    <SegmentedControl
      className="mode-tabs"
      aria-label="Design mode"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      {Object.entries(modes).map(([id, { name, icon: Icon }]) => (
        <SegmentedControlItem key={id} value={id}>
          <Icon aria-hidden="true" size={16} />
          {name}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export function DesignBrief({
  value,
  onChange,
  onContinue,
  onAttach,
  tools,
  hasReference,
  onTour,
}: {
  value: string;
  onChange: (value: string) => void;
  onContinue: () => void;
  onAttach: () => void;
  tools?: ReactNode;
  hasReference: boolean;
  onTour: () => void;
}) {
  const [attachmentError, setAttachmentError] = useState("");
  const attachmentHint =
    "Images are not attached here. Use Add reference to select or upload a reference image.";
  return (
    <div className="design-brief ai-surface">
      <div className="brief-heading">
        <div>
          <Sparkles aria-hidden="true" size={18} />
          <h2>What would you like to create?</h2>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onTour}>
          Studio tour
          <ArrowRight aria-hidden="true" size={14} />
        </Button>
      </div>
      <PromptInput
        onSubmit={() => onContinue()}
        maxFiles={0}
        onError={() => setAttachmentError(attachmentHint)}
      >
        <PromptInputBody>
          <PromptInputTextarea
            aria-label="Home design brief"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            maxLength={2500}
            onPaste={(event) => {
              if (
                Array.from(event.clipboardData.items).some(
                  (item) => item.kind === "file",
                )
              ) {
                event.preventDefault();
                setAttachmentError(attachmentHint);
              }
            }}
            placeholder="A silhouette, a texture, a whole new collection. Start with an idea…"
            className="min-h-28 p-5 text-base"
          />
        </PromptInputBody>
        <PromptInputFooter className="px-4 pb-4">
          <PromptInputTools>
            <PromptInputButton type="button" onClick={onAttach}>
              <Paperclip aria-hidden="true" size={16} />
              Add reference
            </PromptInputButton>
            {tools}
          </PromptInputTools>
          <Button type="submit">
            {value || hasReference
              ? "Continue this brief"
              : "Open Design studio"}
            <ArrowRight aria-hidden="true" size={16} />
          </Button>
        </PromptInputFooter>
      </PromptInput>
      {attachmentError && (
        <p role="status" className="attachment-note">
          {attachmentError}
        </p>
      )}
      <div className="brief-footnote">
        <span>Your brief stays saved in this browser.</span>
        <span>{value.length.toLocaleString()} / 2,500</span>
      </div>
    </div>
  );
}
