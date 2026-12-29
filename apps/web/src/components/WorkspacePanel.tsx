import { DesignPanel } from './DesignPanel';
import { AnimatePresence, motion } from 'motion/react';
import React, { useState, useEffect } from 'react';
import {
  GitCommit,
  Terminal,
  FolderTree,
  FileCode,
  Copy,
  CheckCheck,
  Globe,
  ExternalLink,
  RotateCw,
  Smartphone,
  Tablet,
  Monitor,
  Lock,
  GitBranch,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { FileChange, Message, Project, User, GitStatus } from '../api/client';

interface WorkspacePanelProps {
  fileChanges: FileChange[];
  messages: Message[];
  sessionId: string;
  currentProject?: Project | null;
  currentUser?: User | null;
}

export const WorkspacePanel: React.FC<WorkspacePanelProps> = ({
  fileChanges,
  messages,
  sessionId,
  currentProject,
  currentUser,
}) => {
  const [activeTab, setActiveTab] = useState<'diff' | 'terminal' | 'preview' | 'files' | 'design'>('preview');
  const [selectedFileChange, setSelectedFileChange] = useState<FileChange | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewKey, setPreviewKey] = useState(Date.now());
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  // Git Push Modal state
  const [showGitModal, setShowGitModal] = useState(false);
  const [gitStatus, setGitStatus] = useState<GitStatus | null>(null);
  const [isLoadingGit, setIsLoadingGit] = useState(false);
  const [isPushingGit, setIsPushingGit] = useState(false);
  const [gitCommitMessage, setGitCommitMessage] = useState('feat: update project via Devin AI');
  const [gitBranch, setGitBranch] = useState('main');
  const [gitRemoteUrl, setGitRemoteUrl] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [gitPushResult, setGitPushResult] = useState<{
    success: boolean;
    summary: string;
    commitHash?: string;
    branch?: string;
    remoteUrl?: string;
    stdout?: string;
    stderr?: string;
  } | null>(null);

  // Default to first file change if none selected
  const activeChange = selectedFileChange || fileChanges[fileChanges.length - 1] || null;

  // Sync remote URL when project changes
  useEffect(() => {
    if (currentProject?.repositoryUrl) {
      setGitRemoteUrl(currentProject.repositoryUrl);
    }
  }, [currentProject]);

  const loadGitStatus = async () => {
    if (!sessionId) return;
    setIsLoadingGit(true);
    try {
      const status = await api.getGitStatus(sessionId);
      setGitStatus(status);
      if (status.branch) setGitBranch(status.branch);
      if (status.remoteUrl) setGitRemoteUrl(status.remoteUrl);
      else if (status.projectRepoUrl) setGitRemoteUrl(status.projectRepoUrl);
    } catch (err: any) {
      console.warn('Could not fetch git status', err);
    } finally {
      setIsLoadingGit(false);
    }
  };

  const handleOpenGitModal = () => {
    if (!sessionId) return;
    setGitPushResult(null);
    setShowGitModal(true);
    loadGitStatus();
  };

  const handleExecuteGitPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId) return;
    setIsPushingGit(true);
    setGitPushResult(null);

    try {
      const res = await api.pushGit(sessionId, {
        commitMessage: gitCommitMessage.trim() || 'feat: update project files via Devin AI',
        branch: gitBranch.trim() || 'main',
        remoteUrl: gitRemoteUrl.trim() || undefined,
        githubToken: githubToken.trim() || undefined,
        authorName: currentUser?.name || 'Devin AI',
        authorEmail: currentUser?.email || 'devin@ai-agent.local',
      });

      setGitPushResult({
        success: res.success,
        summary: res.summary,
        commitHash: res.commitHash,
        branch: res.branch,
        remoteUrl: res.remoteUrl,
        stdout: res.stdout,
        stderr: res.stderr,
      });

      if (res.success) {
        // Refresh git status
        loadGitStatus();
      }
    } catch (err: any) {
      setGitPushResult({
        success: false,
        summary: err.message || 'Git push operation failed.',
      });
    } finally {
      setIsPushingGit(false);
    }
  };

  // Extract commands run by agent from message traces
  const commandTraces: Array<{
    command: string;
    stdout?: string;
    stderr?: string;
    exitCode?: number;
    time: string;
  }> = [];

  messages.forEach((msg) => {
    if (msg.rawTrace?.toolCalls) {
      msg.rawTrace.toolCalls.forEach((call: any, idx: number) => {
        const toolName = call.toolName || call.name;
        const args = call.args || call.arguments;
        if (toolName === 'run_command' && args?.command) {
          const result = msg.rawTrace?.toolResults?.[idx]?.result;
          commandTraces.push({
            command: args.command,
            stdout: result?.stdout,
            stderr: result?.stderr,
            exitCode: result?.exitCode ?? 0,
            time: new Date(msg.createdAt).toLocaleTimeString(),
          });
        }
      });
    }
  });

  const handleCopyDiff = () => {
    if (activeChange?.diff) {
      navigator.clipboard.writeText(activeChange.diff);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleReloadPreview = () => {
    setPreviewKey(Date.now());
  };

  const apiBase = (import.meta as any).env?.VITE_API_BASE ?? 'http://localhost:3000';
  const previewUrl = sessionId
    ? `${apiBase}/sessions/${sessionId}/sandbox/preview/index.html`
    : '';

  const renderDiffLine = (line: string, index: number) => {
    let lineClass = 'diff-line-normal';
    if (line.startsWith('+') && !line.startsWith('+++')) {
      lineClass = 'diff-line-add';
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      lineClass = 'diff-line-del';
    } else if (line.startsWith('@@') || line.startsWith('Index:') || line.startsWith('===')) {
      lineClass = 'diff-line-meta';
    }

    return (
      <div key={index} className={`diff-line ${lineClass}`}>
        <span className="diff-line-number">{index + 1}</span>
        <span className="diff-line-content">{line || ' '}</span>
      </div>
    );
  };

  return (
    <div className="workspace-panel">
      {/* Workspace Tabs Header */}
      <div className="workspace-tabs-header">
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          <button
            className={`tab-btn ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => setActiveTab('preview')}
          >
            <Globe size={15} className="text-emerald" />
            <span>Live Preview</span>
            {activeTab === 'preview' && <motion.span layoutId="tab-line" className="tab-line" />}
          </button>

          <button
            className={`tab-btn ${activeTab === 'diff' ? 'active' : ''}`}
            onClick={() => setActiveTab('diff')}
          >
            <GitCommit size={15} />
            <span>Code Changes</span>
            {fileChanges.length > 0 && <span className="tab-counter">{fileChanges.length}</span>}
            {activeTab === 'diff' && <motion.span layoutId="tab-line" className="tab-line" />}
          </button>

          <button
            className={`tab-btn ${activeTab === 'terminal' ? 'active' : ''}`}
            onClick={() => setActiveTab('terminal')}
          >
            <Terminal size={15} />
            <span>Terminal</span>
            {commandTraces.length > 0 && <span className="tab-counter">{commandTraces.length}</span>}
            {activeTab === 'terminal' && <motion.span layoutId="tab-line" className="tab-line" />}
          </button>

          <button
            className={`tab-btn ${activeTab === 'files' ? 'active' : ''}`}
            onClick={() => setActiveTab('files')}
          >
            <FolderTree size={15} />
            <span>Workspace Files</span>
            {activeTab === 'files' && <motion.span layoutId="tab-line" className="tab-line" />}
          </button>

          <button className={`tab-btn ${activeTab === 'design' ? 'active' : ''}`} onClick={() => setActiveTab('design')}>
            <span>Design</span>
            {activeTab === 'design' && <motion.span layoutId="tab-line" className="tab-line" />}
          </button>
        </div>

        {/* GitHub Push Action Button */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            className="btn-secondary btn-sm"
            onClick={handleOpenGitModal}
            disabled={!sessionId}
            title={sessionId ? 'Commit & Push changes to GitHub repository' : 'Start a session to push code'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderColor: 'rgba(56, 189, 248, 0.3)',
              color: '#38bdf8',
              opacity: sessionId ? 1 : 0.5,
              cursor: sessionId ? 'pointer' : 'not-allowed',
            }}
          >
            <GitBranch size={14} />
            <span>Push to GitHub</span>
          </button>
        </div>
      </div>

      {/* Tab Content: Live Browser Preview */}
      {activeTab === 'design' && <DesignPanel key={sessionId} sessionId={sessionId} />}
      {activeTab === 'preview' && (
        <div className="tab-content preview-tab-content">
          <div className="browser-mockup">
            {/* Browser Window Address Bar */}
            <div className="browser-address-bar">
              <div className="browser-nav-buttons">
                <button
                  className="browser-btn"
                  onClick={handleReloadPreview}
                  title="Reload Live Preview"
                >
                  <RotateCw size={13} />
                </button>
              </div>

              <div className="browser-url-input">
                <Lock size={12} className="url-lock-icon" />
                <span className="url-protocol">http://</span>
                <span className="url-domain">sandbox.local</span>
                <span className="url-path">/index.html</span>
              </div>

              <div className="browser-viewport-toggles">
                <button
                  className={`viewport-btn ${viewportMode === 'desktop' ? 'active' : ''}`}
                  onClick={() => setViewportMode('desktop')}
                  title="Desktop View (100%)"
                >
                  <Monitor size={14} />
                </button>
                <button
                  className={`viewport-btn ${viewportMode === 'tablet' ? 'active' : ''}`}
                  onClick={() => setViewportMode('tablet')}
                  title="Tablet View (768px)"
                >
                  <Tablet size={14} />
                </button>
                <button
                  className={`viewport-btn ${viewportMode === 'mobile' ? 'active' : ''}`}
                  onClick={() => setViewportMode('mobile')}
                  title="Mobile View (375px)"
                >
                  <Smartphone size={14} />
                </button>

                {previewUrl && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="browser-btn btn-external"
                    title="Open in new browser tab"
                  >
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>

            {/* Iframe Viewport Area */}
            <div className={`browser-viewport-container viewport-${viewportMode}`}>
              {sessionId ? (
                <iframe
                  key={previewKey}
                  src={previewUrl}
                  title="Live Sandbox Preview"
                  className="preview-iframe"
                  sandbox="allow-scripts allow-forms allow-same-origin allow-modals"
                />
              ) : (
                <div className="tab-empty-state">
                  <Globe size={36} className="empty-tab-icon" />
                  <h4>No active session</h4>
                  <p>Start a session to preview live web applications.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab Content: Code Diff */}
      {activeTab === 'diff' && (
        <div className="tab-content diff-tab-content">
          {fileChanges.length === 0 ? (
            <div className="tab-empty-state">
              <FileCode size={36} className="empty-tab-icon" />
              <h4>No file changes yet</h4>
              <p>When Devin edits or creates code in the sandbox, diffs will appear here in real-time.</p>
            </div>
          ) : (
            <div className="diff-split-view">
              {/* Files sidebar list */}
              <div className="diff-files-sidebar">
                <div className="sidebar-header">
                  <span>Modified Files</span>
                  <span className="files-count">{fileChanges.length} files</span>
                </div>
                <div className="files-scroll-list">
                  {fileChanges.map((change) => {
                    const isSelected = activeChange?.id === change.id;
                    const statusClass = (change.status || 'COMMITTED').toLowerCase();
                    return (
                      <button
                        key={change.id}
                        className={`file-list-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedFileChange(change)}
                      >
                        <FileCode size={14} className="file-icon" />
                        <span className="file-path">{change.filePath}</span>
                        <span className={`status-tag ${statusClass}`}>
                          {change.status || 'COMMITTED'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Diff Viewer */}
              <div className="diff-viewer">
                {activeChange ? (
                  <>
                    <div className="diff-viewer-header">
                      <div className="diff-file-title">
                        <FileCode size={15} />
                        <span className="font-mono">{activeChange.filePath}</span>
                        <span className={`status-tag ${(activeChange.status || 'COMMITTED').toLowerCase()}`}>
                          {activeChange.status}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="btn-copy-diff" onClick={handleOpenGitModal} title="Push code to GitHub">
                          <GitBranch size={13} />
                          <span>Push</span>
                        </button>
                        <button className="btn-copy-diff" onClick={handleCopyDiff} title="Copy Diff">
                          {copied ? <CheckCheck size={14} className="text-emerald" /> : <Copy size={14} />}
                          <span>{copied ? 'Copied!' : 'Copy Diff'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="diff-body font-mono">
                      {activeChange.diff.split('\n').map((line, idx) => renderDiffLine(line, idx))}
                    </div>
                  </>
                ) : (
                  <div className="tab-empty-state">
                    <p>Select a file to inspect diff</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Terminal Console */}
      {activeTab === 'terminal' && (
        <div className="tab-content terminal-tab-content font-mono">
          <div className="terminal-header">
            <div className="terminal-dots">
              <span className="term-dot dot-red"></span>
              <span className="term-dot dot-yellow"></span>
              <span className="term-dot dot-green"></span>
            </div>
            <span className="terminal-title">Devin Sandbox Console — bash</span>
          </div>

          <div className="terminal-output-body">
            {commandTraces.length === 0 ? (
              <div className="terminal-empty">
                <span className="term-prompt">$</span>
                <span className="term-dim">Terminal ready. Waiting for Devin to run sandbox commands...</span>
              </div>
            ) : (
              commandTraces.map((cmd, idx) => (
                <div key={idx} className="terminal-command-entry">
                  <div className="term-cmd-header">
                    <div className="cmd-left">
                      <span className="term-prompt">$</span>
                      <span className="term-cmd-text">{cmd.command}</span>
                    </div>
                    <div className="cmd-right">
                      <span className={`exit-badge ${cmd.exitCode === 0 ? 'exit-ok' : 'exit-fail'}`}>
                        exit {cmd.exitCode}
                      </span>
                      <span className="cmd-timestamp">{cmd.time}</span>
                    </div>
                  </div>

                  {cmd.stdout && <pre className="term-stdout">{cmd.stdout}</pre>}
                  {cmd.stderr && <pre className="term-stderr">{cmd.stderr}</pre>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab Content: Workspace Files */}
      {activeTab === 'files' && (
        <div className="tab-content files-tab-content">
          <div className="files-tree-container">
            <div className="files-tree-header">
              <FolderTree size={16} />
              <span>Project Sandbox: /workspaces/{sessionId?.slice(0, 8)}...</span>
            </div>

            <div className="files-tree-list">
              {fileChanges.length === 0 ? (
                <div className="tab-empty-state">
                  <FolderTree size={36} className="empty-tab-icon" />
                  <h4>Sandbox workspace empty</h4>
                  <p>Send a prompt to Devin to create and manage project files.</p>
                </div>
              ) : (
                Array.from(new Set(fileChanges.map((f) => f.filePath))).map((path, idx) => (
                  <div key={idx} className="tree-file-node">
                    <FileCode size={16} className="tree-icon" />
                    <span className="tree-name font-mono">{path}</span>
                    <span className="tree-meta">Created in sandbox</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Git Push Modal */}
      <AnimatePresence>{showGitModal && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} onClick={() => setShowGitModal(false)}>
          <div className="modal-dialog modal-wide" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <GitBranch size={20} className="text-cyan" />
                <h3 className="modal-title" style={{ margin: 0 }}>Push Workspace to GitHub</h3>
              </div>
              <button
                className="btn-icon-subtle"
                onClick={() => setShowGitModal(false)}
                title="Close"
              >
                <X size={16} />
              </button>
            </div>

            <p className="modal-subtitle">
              Commit the code changes generated by Devin and push them directly to a GitHub repository or remote branch.
            </p>

            {/* Git Status Summary Box */}
            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px',
                marginBottom: '16px',
                fontSize: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Workspace Status:</span>
                <span style={{ color: gitStatus?.isClean ? 'var(--accent-emerald)' : '#38bdf8', fontWeight: 500 }}>
                  {isLoadingGit ? 'Checking...' : gitStatus?.isClean ? 'Working directory clean' : `${gitStatus?.uncommittedFiles?.length || fileChanges.length} modified files ready`}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Current Branch:</span>
                <span className="font-mono" style={{ color: 'var(--text-primary)' }}>
                  {gitStatus?.branch || gitBranch}
                </span>
              </div>
            </div>

            {/* Results Feedback */}
            {gitPushResult && (
              <div
                style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  marginBottom: '16px',
                  fontSize: '12px',
                  background: gitPushResult.success ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)',
                  border: `1px solid ${gitPushResult.success ? 'rgba(16, 185, 129, 0.3)' : 'rgba(244, 63, 94, 0.3)'}`,
                  color: gitPushResult.success ? '#34d399' : '#fb7185',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
                  {gitPushResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{gitPushResult.summary}</span>
                </div>
                {gitPushResult.commitHash && (
                  <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                    Commit: <span className="font-mono">{gitPushResult.commitHash}</span> on branch <span className="font-mono">{gitPushResult.branch}</span>
                  </div>
                )}
                {gitPushResult.stderr && (
                  <pre
                    style={{
                      marginTop: '8px',
                      padding: '8px',
                      background: 'rgba(0, 0, 0, 0.4)',
                      borderRadius: '4px',
                      fontSize: '11px',
                      overflowX: 'auto',
                      whiteSpace: 'pre-wrap',
                      color: '#f87171',
                    }}
                  >
                    {gitPushResult.stderr}
                  </pre>
                )}
              </div>
            )}

            <form onSubmit={handleExecuteGitPush} className="modal-form">
              <div className="form-group">
                <label>GitHub Remote Repository URL</label>
                <input
                  type="text"
                  placeholder="https://github.com/username/repository.git"
                  value={gitRemoteUrl}
                  onChange={(e) => setGitRemoteUrl(e.target.value)}
                />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {currentProject?.repositoryUrl
                    ? 'Pre-filled from current project settings.'
                    : 'Enter the remote GitHub HTTPS repository URL (leave empty to commit locally only).'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label>Target Branch</label>
                  <input
                    type="text"
                    placeholder="main"
                    value={gitBranch}
                    onChange={(e) => setGitBranch(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>GitHub Personal Access Token (PAT)</label>
                  <input
                    type="password"
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                  />
                </div>
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '-6px' }}>
                Personal Access Token is required to push to GitHub (generate one with `repo` scope at github.com/settings/tokens).
              </span>

              <div className="form-group">
                <label>Commit Message</label>
                <textarea
                  rows={2}
                  value={gitCommitMessage}
                  onChange={(e) => setGitCommitMessage(e.target.value)}
                  placeholder="feat: implement requested feature via Devin AI"
                  required
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => setShowGitModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary btn-sm"
                  disabled={isPushingGit}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  {isPushingGit ? (
                    <>
                      <RotateCw size={13} className="animate-spin" />
                      <span>Pushing to GitHub...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud size={14} />
                      <span>Commit & Push</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
};
