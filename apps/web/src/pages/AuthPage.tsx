import React, { useState } from 'react';
import { Bot, KeyRound, Check, Copy, User, ShieldCheck, RefreshCw, GitPullRequest, FolderGit2, Building2 } from 'lucide-react';
import { API_BASE, api } from '../api/client';
import type { User as UserType, Organization } from '../api/client';

interface AuthPageProps {
  currentUser: UserType | null;
  currentOrg?: Organization | null;
  currentUserRole?: string | null;
  orgCount?: number;
  repoCount?: number;
  onLoginSuccess: (user: UserType) => void | Promise<void>;
  onLogout: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  currentUser,
  currentOrg,
  currentUserRole = 'OWNER',
  orgCount = 1,
  repoCount = 1,
  onLoginSuccess,
  onLogout,
}) => {
  const [emailInput, setEmailInput] = useState('');
  const [tokenCopied, setTokenCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const currentToken = api.getToken();

  const handleDevLogin = async (email: string) => {
    setIsLoading(true);
    setLoginError(null);
    try {
      const data = await api.devLogin(email);
      await onLoginSuccess(data.user);
      setEmailInput('');
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyToken = () => {
    if (currentToken) {
      navigator.clipboard.writeText(currentToken);
      setTokenCopied(true);
      setTimeout(() => setTokenCopied(false), 2000);
    }
  };

  const getRoleBadgeClass = (role?: string | null) => {
    switch (role) {
      case 'OWNER':
        return 'role-pill role-owner';
      case 'MANAGER':
        return 'role-pill role-manager';
      case 'DEVELOPER':
        return 'role-pill role-developer';
      default:
        return 'role-pill role-viewer';
    }
  };

  if (!currentUser) {
    return (
      <main className="auth-landing">
        <section className="auth-landing-card">
          <div className="auth-landing-brand">
            <Bot size={26} />
            <span>Devin</span>
          </div>
          <h1>Your AI teammate for software engineering</h1>
          <p className="auth-landing-description">
            Sign in to create or select an organization, manage projects, and work with Devin.
            Organization owners assign member roles.
          </p>

          {loginError && (
            <div className="auth-login-error" role="alert">
              {loginError}
            </div>
          )}

          <a href={`${API_BASE}/auth/github`} className="btn-github-oauth">
            <GitPullRequest size={18} />
            <span>Sign in with GitHub</span>
          </a>

          {import.meta.env.DEV && (
            <>
              <div className="divider-h my-4" />
              <p className="auth-dev-login-label">Local development sign-in</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (emailInput.trim()) void handleDevLogin(emailInput.trim());
                }}
                className="custom-login-form"
              >
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  required
                  disabled={isLoading}
                />
                <button type="submit" className="btn-primary" disabled={isLoading}>
                  {isLoading ? <RefreshCw size={14} className="animate-spin" /> : 'Continue'}
                </button>
              </form>
            </>
          )}

          <p className="auth-landing-footer">
            GitHub sign-in requires OAuth credentials in the API environment.
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Authentication & Profile</h1>
          <p className="page-description">
            Manage your credentials, organization roles, and GitHub OAuth sessions.
          </p>
        </div>
      </div>

      <div className="auth-layout-grid">
        {/* Current User Card */}
        <div className="auth-card">
          <div className="auth-card-header">
            <User size={20} className="text-emerald" />
            <h3>Active Profile & Role</h3>
          </div>

          <div className="profile-details-box">
            <div className="profile-avatar-large">
              {currentUser?.name?.[0] || currentUser?.email?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="profile-meta">
              <h4>{currentUser?.name || currentUser?.email?.split('@')[0] || 'Authenticated User'}</h4>
              <span className="profile-email font-mono">{currentUser?.email || 'user@example.com'}</span>
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px', alignItems: 'center' }}>
                <span className="profile-badge">
                  <ShieldCheck size={13} /> Active Session
                </span>
                <span className={getRoleBadgeClass(currentUserRole)}>
                  {currentUserRole || 'DEVELOPER'}
                </span>
              </div>
            </div>
          </div>

          {/* User Status / Membership Overview */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
              marginBottom: '16px',
            }}
          >
            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '11px', marginBottom: '4px' }}>
                <Building2 size={13} />
                <span>Organizations</span>
              </div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {orgCount} {orgCount === 1 ? 'Org' : 'Orgs'}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Current: {currentOrg?.name || 'Default'}
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '11px', marginBottom: '4px' }}>
                <FolderGit2 size={13} />
                <span>Repositories / Projects</span>
              </div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {repoCount} {repoCount === 1 ? 'Repo' : 'Repos'}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Role: {currentUserRole || 'Developer'}
              </div>
            </div>
          </div>

          <div className="token-box">
            <div className="token-header">
              <span>Bearer JWT Token</span>
              <button className="btn-copy-token" onClick={handleCopyToken}>
                {tokenCopied ? <Check size={13} className="text-emerald" /> : <Copy size={13} />}
                <span>{tokenCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="token-preview font-mono">
              {currentToken ? `${currentToken.slice(0, 32)}...${currentToken.slice(-16)}` : 'No token'}
            </div>
          </div>

          <button className="btn-action-danger mt-4" onClick={onLogout}>
            Sign Out
          </button>
        </div>

        {import.meta.env.DEV && <div className="auth-card">
          <div className="auth-card-header">
            <KeyRound size={20} className="text-cyan" />
            <h3>Switch Account / Dev Login</h3>
          </div>

          <p className="auth-card-text">
            Local-only identities for testing. Organization owners assign member roles.
          </p>

          {loginError && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#fca5a5',
              padding: '8px 12px',
              borderRadius: '6px',
              fontSize: '12px',
              marginBottom: '12px',
            }}>
              {loginError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (emailInput.trim()) void handleDevLogin(emailInput.trim());
            }}
            className="custom-login-form"
          >
            <input
              type="email"
              placeholder="Enter custom email address..."
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              required
              disabled={isLoading}
            />
            <button type="submit" className="btn-primary" disabled={isLoading}>
              {isLoading ? <RefreshCw size={14} className="animate-spin" /> : 'Log In'}
            </button>
          </form>
        </div>}
      </div>
    </div>
  );
};
