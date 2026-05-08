import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Button,
  Container,
  Form,
  Header,
  Icon,
  Input,
  Segment,
} from "semantic-ui-react";
import { streamAskAi } from "./chat/streamAskAi";
import type { ChatMessage } from "./chat/types";

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "Hey! Ask me anything 👋" },
  ]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const rafScrollRef = useRef<number | null>(null);
  const userPinnedToBottomRef = useRef(true);
  const prevMessageCountRef = useRef(0);

  const scheduleScrollToBottom = (behavior: ScrollBehavior) => {
    if (rafScrollRef.current != null) cancelAnimationFrame(rafScrollRef.current);
    rafScrollRef.current = requestAnimationFrame(() => {
      const el = chatBoxRef.current;
      if (!el) return;
      // Use container scrolling to avoid repeated scrollIntoView animations.
      if (behavior === "smooth" && "scrollTo" in el) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      } else {
        el.scrollTop = el.scrollHeight;
      }
    });
  };

  useLayoutEffect(() => {
    const newMessageCount = messages.length;
    const messageCountIncreased = newMessageCount > prevMessageCountRef.current;
    prevMessageCountRef.current = newMessageCount;

    if (!userPinnedToBottomRef.current) return;

    // Smooth scroll only when a new message is appended (rare).
    // During streaming updates, avoid re-triggering smooth animations (flicker).
    scheduleScrollToBottom(messageCountIncreased ? "smooth" : "auto");
  }, [messages, isSending]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const sendMessage = async () => {
    const prompt = input.trim();
    if (!prompt || isSending) return;

    abortRef.current?.abort();
    const abortController = new AbortController();
    abortRef.current = abortController;

    setIsSending(true);
    setError(null);
    setInput("");

    const userMessage: ChatMessage = { role: "user", content: prompt };
    const assistantMessage: ChatMessage = { role: "assistant", content: "" };
    setMessages((prev) => [...prev, userMessage, assistantMessage]);

    try {
      let assistantContent = "";
      await streamAskAi({
        prompt,
        signal: abortController.signal,
        onChunk: (chunk) => {
          assistantContent += chunk;
          setMessages((prev) => {
            if (prev.length === 0) return prev;
            const updated = [...prev];
            const last = updated[updated.length - 1];
            if (last?.role !== "assistant") return updated;
            updated[updated.length - 1] = { role: "assistant", content: assistantContent };
            return updated;
          });
        },
      });
    } catch (e) {
      if (abortController.signal.aborted) return;
      const message = e instanceof Error ? e.message : "Request failed.";
      setError(message);
      setMessages((prev) => {
        const updated = [...prev];
        const last = updated[updated.length - 1];
        if (last?.role === "assistant" && !last.content) {
          updated[updated.length - 1] = {
            role: "assistant",
            content: `Sorry — something went wrong.\n\n${message}`,
          };
        }
        return updated;
      });
    } finally {
      if (!abortController.signal.aborted) setIsSending(false);
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    setIsSending(false);
  };

  return (
    <Container style={{ padding: "18px 12px", height: "100vh", display: "flex", flexDirection: "column" }}>
      <Header as="h2" style={{ marginBottom: 12 }}>
        <Icon name="comments outline" />
        <Header.Content>Chat Pulse</Header.Content>
      </Header>

      <Segment
        ref={chatBoxRef}
        style={{
          flex: 1,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
        onScroll={() => {
          const el = chatBoxRef.current;
          if (!el) return;
          const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          userPinnedToBottomRef.current = distanceFromBottom < 80;
        }}
      >
        {error ? (
          <Segment color="red" secondary style={{ alignSelf: "center" }}>
            {error}
          </Segment>
        ) : null}

        {messages.map((msg, i) => (
          <Segment
            key={i}
            color={msg.role === "user" ? "green" : "violet"}
            secondary={msg.role !== "user"}
            style={{
              alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "78%",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              textAlign: "left",
            }}
          >
            <ReactMarkdown
              components={{
                code({ children, className }) {
                  return (
                    <code
                      className={className}
                      style={{
                        background: "#222",
                        color: "#0f0",
                        padding: "4px 6px",
                        borderRadius: "4px",
                        fontFamily: "ui-monospace, Consolas, monospace",
                      }}
                    >
                      {children}
                    </code>
                  );
                },
              }}
            >
              {msg.content}
            </ReactMarkdown>
          </Segment>
        ))}
      </Segment>

      <Form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        style={{ marginTop: 12 }}
      >
        <Input
          fluid
          value={input}
          onChange={(_, data) => setInput(String(data.value ?? ""))}
          placeholder="Type a message…"
          action
          disabled={isSending}
        >
          <input
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
          />
          <Button
            primary
            type="submit"
            disabled={isSending || !input.trim()}
            loading={isSending}
            icon
            labelPosition="right"
          >
            Send
            <Icon name="send" />
          </Button>
          <Button
            type="button"
            disabled={!isSending}
            onClick={stopStreaming}
            icon
            title="Stop streaming"
          >
            <Icon name="stop" />
          </Button>
        </Input>
      </Form>
    </Container>
  );
}