import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useChat } from "@ai-sdk/react";
import {
  ArrowUpRight,
  Check,
  Copy,
  LoaderCircle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { createBloomTransport } from "./assistant-transport";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Suggestion } from "@/components/ai-elements/suggestion";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  api: Parameters<typeof createBloomTransport>[0];
  available: boolean;
  busy: string;
  setBusy: Dispatch<SetStateAction<string>>;
  onSettled: () => Promise<void>;
};

function CopyAnswer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={copied ? "Answer copied" : "Copy answer"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? (
        <Check aria-hidden="true" size={14} />
      ) : (
        <Copy aria-hidden="true" size={14} />
      )}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

export function StudioAssistant({
  open,
  onOpenChange,
  api,
  available,
  busy,
  setBusy,
  onSettled,
}: Props) {
  const [input, setInput] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const attachmentHint =
    "Ask Bloom accepts text only. To use a garment image, add it as a reference in Design studio.";
  const transport = useMemo(() => createBloomTransport(api), [api]);
  const { messages, sendMessage, setMessages, status, error, clearError } =
    useChat({
      transport,
      onFinish: async () => {
        await onSettled();
      },
      onError: () => {
        void onSettled();
      },
    });
  const pending = status === "submitted" || status === "streaming";
  useEffect(() => {
    setBusy((current) =>
      pending ? "assistant" : current === "assistant" ? "" : current,
    );
  }, [pending, setBusy]);
  const blocked = !available || pending || !!(busy && busy !== "assistant");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="bloom-assistant ai-surface inset-y-3 right-3 left-auto flex h-[calc(100dvh-24px)] w-[min(460px,calc(100vw-24px))] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl p-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById("bloom-assistant-launcher")?.focus();
        }}
      >
        <DialogHeader className="border-b px-6 py-5 text-left">
          <div className="assistant-heading">
            <span className="assistant-symbol">
              <Sparkles aria-hidden="true" size={20} />
            </span>
            <div>
              <DialogTitle>Meet your studio partner</DialogTitle>
              <DialogDescription>
                A little perspective. A new possibility.
              </DialogDescription>
            </div>
          </div>
          <div className="assistant-toolbar">
            <Badge variant="secondary">
              {available ? "Fashion advice · Claude" : "Assistant offline"}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!messages.length || pending}
              onClick={() => {
                setMessages([]);
                clearError();
              }}
              aria-label="Clear conversation"
            >
              <Trash2 aria-hidden="true" size={14} />
              Clear
            </Button>
          </div>
        </DialogHeader>
        <Conversation aria-label="Bloom conversation" className="min-h-0">
          <ConversationContent className="gap-6 p-6">
            {!messages.length && (
              <ConversationEmptyState
                icon={<Sparkles aria-hidden="true" size={28} />}
                title="A fresh pair of eyes."
                description="Explore silhouettes, find the right fabric, or shape your next collection."
              >
                <div className="assistant-empty-symbol">
                  <Sparkles aria-hidden="true" size={28} />
                </div>
                <h3>A fresh pair of eyes.</h3>
                <p>
                  Explore silhouettes, find the right fabric, or shape your next
                  collection.
                </p>
                <div className="assistant-suggestions">
                  {[
                    "What fabric works for a structured summer jacket?",
                    "Help me plan a cohesive five-piece capsule.",
                    "How can I make a utility jacket feel more refined?",
                  ].map((suggestion) => (
                    <Suggestion
                      className="h-auto w-full min-w-0 justify-between whitespace-normal text-left"
                      key={suggestion}
                      suggestion={suggestion}
                      onClick={setInput}
                    >
                      <span>{suggestion}</span>
                      <ArrowUpRight aria-hidden="true" size={15} />
                    </Suggestion>
                  ))}
                </div>
              </ConversationEmptyState>
            )}
            {messages.map((message) => (
              <Message key={message.id} from={message.role}>
                <span className="message-author">
                  {message.role === "user" ? "YOU" : "BLOOM"}
                </span>
                <MessageContent>
                  {message.parts
                    .filter((part) => part.type === "text")
                    .map((part, index) =>
                      message.role === "assistant" ? (
                        <MessageResponse key={index}>
                          {part.text}
                        </MessageResponse>
                      ) : (
                        <p key={index}>{part.text}</p>
                      ),
                    )}
                </MessageContent>
                {message.role === "assistant" && (
                  <CopyAnswer
                    text={message.parts
                      .filter((part) => part.type === "text")
                      .map((part) => part.text)
                      .join("\n")}
                  />
                )}
              </Message>
            ))}
            {pending && (
              <div role="status" className="assistant-thinking">
                <LoaderCircle
                  aria-hidden="true"
                  size={16}
                  className="animate-spin"
                />
                Finding your next direction…
              </div>
            )}
            {error && (
              <div className="assistant-error" role="alert">
                <p>{error.message}</p>
                <small>No automatic retry was made.</small>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearError}
                >
                  Dismiss
                </Button>
              </div>
            )}
          </ConversationContent>
          <ConversationScrollButton aria-label="Scroll to latest answer" />
        </Conversation>
        <div className="assistant-composer">
          <PromptInput
            maxFiles={0}
            onError={() => setAttachmentError(attachmentHint)}
            onSubmit={async () => {
              const text = input.trim();
              if (blocked || text.length < 3) return;
              setInput("");
              await sendMessage({ text });
            }}
          >
            <PromptInputBody>
              <PromptInputTextarea
                aria-label="Ask Bloom"
                placeholder="What’s on your mind?"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={3000}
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
                disabled={!available}
                className="min-h-20 px-4 pt-4"
              />
            </PromptInputBody>
            <PromptInputFooter className="px-3 pb-3">
              <span className="assistant-input-hint">
                Shift + Enter for a new line
              </span>
              <PromptInputSubmit
                aria-label="Send question"
                data-agent-confirm="Reserves $0.03 of the Anthropic allowance to answer this question"
                status={status}
                disabled={blocked || input.trim().length < 3}
              />
            </PromptInputFooter>
          </PromptInput>
          {attachmentError && (
            <p role="status" className="attachment-note">
              {attachmentError}
            </p>
          )}
          <p className="assistant-reservation">
            {available ? (
              <>
                Each question is a fresh conversation. $0.03 is set aside per
                answer.
                <br />
                Review advice before production.
              </>
            ) : (
              "Fashion advice isn’t available right now. You can still organize references and edit your tech packs."
            )}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
