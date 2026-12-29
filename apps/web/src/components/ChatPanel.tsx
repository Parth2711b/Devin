import { AnimatePresence, motion } from 'motion/react';
import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  User,
  Terminal,
  Code,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Loader2,
  Copy,
  CheckCheck,
  Square,
} from 'lucide-react';
import type { Message } from '../api/client';

interface ChatPanelProps {
  messages: Message[];
  isAgentRunning: boolean;
  onSendPrompt: (prompt: string) => void;
  onStopAgent?: () => void;
}

// Lightweight Markdown Formatter
const FormattedMarkdown: React.FC<{ text: string }> = ({ text }) => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  if (!text) return null;

  // Split into code blocks and normal prose
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="formatted-markdown-body" style={{ lineHeight: 1.6 }}>
      {parts.map((part, partIdx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const firstLineEnd = part.indexOf('\n');
          const lang = part.slice(3, firstLineEnd > 0 ? firstLineEnd : 3).trim();
          const codeContent = firstLineEnd > 0 ? part.slice(firstLineEnd + 1, -3).trim() : part.slice(3, -3).trim();

          return (
            <div
              key={partIdx}
              className="code-block-container font-mono"
              style={{
                margin: '10px 0',
                background: '#090d16',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                overflow: 'hidden',
                fontSize: '12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'rgba(255, 255, 255, 0.04)',
                  padding: '6px 12px',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
                  fontSize: '11px',
                  color: '#94a3b8',
                }}
              >
                <span>{lang || 'code'}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(codeContent, partIdx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                  title="Copy code"
                >
                  {copiedIndex === partIdx ? (
                    <>
                      <CheckCheck size={12} className="text-emerald" />
                      <span className="text-emerald">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre style={{ margin: 0, padding: '12px', overflowX: 'auto', color: '#e2e8f0' }}>
                <code>{codeContent}</code>
              </pre>
            </div>
          );
        }

        // Process markdown lines for prose
        const lines = part.split('\n');
        return (
          <div key={partIdx}>
            {lines.map((line, lineIdx) => {
              if (!line.trim()) {
                return <div key={lineIdx} style={{ height: '8px' }} />;
              }

              // Headers
              if (line.startsWith('### ')) {
                return <h4 key={lineIdx} style={{ fontSize: '14px', fontWeight: 600, color: '#f8fafc', margin: '10px 0 4px' }}>{line.slice(4)}</h4>;
              }
              if (line.startsWith('## ')) {
                return <h3 key={lineIdx} style={{ fontSize: '15px', fontWeight: 600, color: '#f8fafc', margin: '12px 0 6px' }}>{line.slice(3)}</h3>;
              }
              if (line.startsWith('# ')) {
                return <h2 key={lineIdx} style={{ fontSize: '16px', fontWeight: 700, color: '#f8fafc', margin: '14px 0 6px' }}>{line.slice(2)}</h2>;
              }

              // Bullet items
              if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
                const bulletText = line.trim().slice(2);
                return (
                  <div key={lineIdx} style={{ display: 'flex', gap: '6px', margin: '3px 0', paddingLeft: '8px' }}>
                    <span style={{ color: '#38bdf8' }}>•</span>
                    <span>{renderInline(bulletText)}</span>
                  </div>
                );
              }

              return (
                <p key={lineIdx} style={{ margin: '3px 0' }}>
                  {renderInline(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

// Simple inline parser for bold and inline code
function renderInline(text: string): React.ReactNode {
  // Regex to match **bold** or `code`
  const tokens = text.split(/(\*\*.*?\*\*|`.*?`)/g);

  return tokens.map((token, i) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={i} style={{ color: '#f8fafc', fontWeight: 600 }}>
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={i}
          className="font-mono"
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            padding: '1px 5px',
            borderRadius: '4px',
            fontSize: '11.5px',
            color: '#38bdf8',
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return token;
  });
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  isAgentRunning,
  onSendPrompt,
  onStopAgent,
}) => {
  const [prompt, setPrompt] = useState('');
  const [expandedTrace, setExpandedTrace] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isAgentRunning]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim() || isAgentRunning) return;
    onSendPrompt(prompt.trim());
    setPrompt('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const toggleTrace = (id: string) => {
    setExpandedTrace((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const samplePrompts = [
    'Build a modern Pomodoro Timer web app with sound alerts and task tracking',
    'Create an interactive Kanban Board with drag-and-drop and local storage',
    'Build a Weather Dashboard web app with search, 5-day forecast, and sleek dark UI',
    'Create an Express server with /health and /items endpoints and automated tests',
  ];

  return (
    <div className="chat-panel">
      <div className="chat-messages-container">
        {messages.length === 0 ? (
          <div className="chat-empty-state">
            <div className="empty-icon-wrap">
              <Bot size={40} className="empty-icon" />
            </div>
            <h3>What should we build today?</h3>
            <p>
              I can build web applications with live previews, write backend services, execute commands, run tests, and push code directly to GitHub.
            </p>

            <div className="sample-prompts-grid">
              {samplePrompts.map((sample, idx) => (
                <button
                  key={idx}
                  className="sample-prompt-chip"
                  onClick={() => onSendPrompt(sample)}
                  disabled={isAgentRunning}
                >
                  <Sparkles size={14} className="chip-icon" />
                  <span>{sample}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="messages-list">
            {messages.map((msg) => {
              const isUser = msg.role === 'USER';
              const hasTrace =
                msg.rawTrace &&
                ((msg.rawTrace.toolCalls && msg.rawTrace.toolCalls.length > 0) ||
                  (msg.rawTrace.toolResults && msg.rawTrace.toolResults.length > 0));
              const isExpanded = expandedTrace[msg.id] ?? false;

              return (
                <div key={msg.id} className={`message-item message-${msg.role.toLowerCase()} ${msg.summaryText.startsWith('Executing:') ? 'message-step' : ''}`}>
                  <div className="message-header">
                    <div className="message-author">
                      <div className={`avatar-icon avatar-${msg.role.toLowerCase()}`}>
                        {isUser ? <User size={14} /> : msg.role === 'SYSTEM' ? <Terminal size={14} /> : <Bot size={14} />}
                      </div>
                      <span className="author-name">{isUser ? 'You' : msg.role === 'SYSTEM' ? 'System' : 'Devin'}</span>
                    </div>
                    <span className="message-time">
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div className="message-body">
                    <div className="message-text">
                      <FormattedMarkdown text={msg.summaryText} />
                    </div>

                    {hasTrace && (
                      <div className="trace-accordion">
                        <button className="trace-toggle-btn" onClick={() => toggleTrace(msg.id)}>
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          <Terminal size={14} />
                          <span>Tool Actions ({msg.rawTrace?.toolCalls?.length || 0})</span>
                        </button>

                        <AnimatePresence initial={false}>{isExpanded && (
                          <motion.div className="trace-details" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} style={{ overflow: 'hidden' }}>
                            {msg.rawTrace?.toolCalls?.map((call: any, idx: number) => (
                              <div key={idx} className="tool-call-block">
                                <div className="tool-call-header">
                                  <Code size={13} />
                                  <span className="tool-name">{call.toolName || 'tool'}</span>
                                </div>
                                <pre className="tool-args">{JSON.stringify(call.args, null, 2)}</pre>
                              </div>
                            ))}
                          </motion.div>
                        )}</AnimatePresence>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isAgentRunning && (
              <div className="message-item message-agent running-bubble" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="message-header">
                    <div className="message-author">
                      <div className="avatar-icon avatar-agent">
                        <Bot size={14} />
                      </div>
                      <span className="author-name">Devin</span>
                    </div>
                  </div>
                  <div className="running-indicator-content" style={{ marginTop: '4px' }}>
                    <Loader2 size={16} className="animate-spin text-emerald" />
                    <span>Devin is thinking, writing code, and running sandbox tests...</span>
                  </div>
                </div>
                {onStopAgent && (
                  <button
                    type="button"
                    onClick={onStopAgent}
                    style={{
                      background: 'rgba(239, 68, 68, 0.2)',
                      border: '1px solid rgba(239, 68, 68, 0.5)',
                      color: '#f87171',
                      padding: '5px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                    title="Stop running agent task"
                  >
                    <Square size={12} fill="currentColor" />
                    <span>Stop</span>
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <div className="chat-input-area">
        <form onSubmit={handleSubmit} className="input-form">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isAgentRunning
                ? 'Devin is actively running tasks...'
                : 'Ask Devin to build an app, write tests, or fix a bug... (Enter to send)'
            }
            disabled={isAgentRunning}
            rows={2}
          />

          <div className="input-actions-bar">
            <span className="shortcut-hint">Press ↵ to send, Shift+↵ for new line</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isAgentRunning && onStopAgent && (
                <button
                  type="button"
                  onClick={onStopAgent}
                  style={{
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    color: '#f87171',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                  title="Stop agent execution"
                >
                  <Square size={12} fill="currentColor" />
                  <span>Stop</span>
                </button>
              )}
              <button
                type="submit"
                className="btn-send"
                disabled={!prompt.trim() || isAgentRunning}
                title="Send to Devin"
              >
                {isAgentRunning ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                <span>{isAgentRunning ? 'Working...' : 'Send'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
