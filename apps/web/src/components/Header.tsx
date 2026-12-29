import React from 'react';
import { Bot, ChevronDown, Sparkles, User as UserIcon, RefreshCw, FolderGit2, ShieldCheck, Plus } from 'lucide-react';
import type { Organization, Project, Session, User } from '../api/client';

interface HeaderProps {
  orgs: Organization[];
  currentOrg: Organization | null;
  onSelectOrg: (org: Organization) => void;
  projects: Project[];
  currentProject: Project | null;
  onSelectProject: (proj: Project) => void;
  sessions: Session[];
  currentSession: Session | null;
  onSelectSession: (sess: Session) => void;
  onNewSession: () => void;
  isLoading: boolean;
  onRefresh: () => void;
  currentUser: User | null;
  currentUserRole?: string | null;
  onOpenNewProject?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  orgs,
  currentOrg,
  onSelectOrg,
  projects,
  currentProject,
  onSelectProject,
  sessions,
  currentSession,
  onSelectSession,
  onNewSession,
  isLoading,
  onRefresh,
  currentUser,
  currentUserRole = 'OWNER',
  onOpenNewProject,
}) => {
  const getStatusBadge = () => {
    const status = currentSession?.status || 'IDLE';
    switch (status) {
      case 'RUNNING':
        return (
          <div className="status-badge status-running">
            <span className="dot pulse-active"></span>
            <span>Running</span>
          </div>
        );
      case 'COMPLETED':
        return (
          <div className="status-badge status-completed">
            <span className="dot"></span>
            <span>Completed</span>
          </div>
        );
      case 'STOPPED':
        return (
          <div className="status-badge status-stopped">
            <span className="dot"></span>
            <span>Stopped</span>
          </div>
        );
      default:
        return (
          <div className="status-badge status-idle" title="Agent is ready and waiting for your prompt">
            <span className="dot" style={{ background: '#38bdf8' }}></span>
            <span style={{ color: '#e2e8f0' }}>Ready</span>
          </div>
        );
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

  return (
    <header className="devin-header">
      <div className="header-left">
        <div className="logo-badge">
          <div className="logo-icon-wrap">
            <Bot size={20} className="logo-icon" />
            <span className="logo-glow"></span>
          </div>
          <span className="logo-text">Devin</span>
          <span className="version-pill">v1.1</span>
        </div>

        <div className="divider-v"></div>

        {/* Org Selector */}
        <div className="selector-group">
          <label>Org:</label>
          <div className="custom-select">
            <select
              value={currentOrg?.id || ''}
              onChange={(e) => {
                const org = orgs.find((o) => o.id === e.target.value);
                if (org) onSelectOrg(org);
              }}
            >
              {orgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="select-arrow" />
          </div>
        </div>

        {/* Project Selector */}
        <div className="selector-group">
          <label>Project / Repo:</label>
          <div className="custom-select" style={{ display: 'flex', alignItems: 'center' }}>
            <select
              value={currentProject?.id || ''}
              onChange={(e) => {
                if (e.target.value === '__NEW__') {
                  onOpenNewProject?.();
                  return;
                }
                const proj = projects.find((p) => p.id === e.target.value);
                if (proj) onSelectProject(proj);
              }}
            >
              {!currentProject && projects.length > 0 && <option value="">Select project</option>}
              {projects.length === 0 ? (
                <option value="">No projects found</option>
              ) : (
                projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))
              )}
              {onOpenNewProject && (
                <option value="__NEW__">+ New Project...</option>
              )}
            </select>
            <ChevronDown size={14} className="select-arrow" />
          </div>
          {onOpenNewProject && (
            <button
              className="btn-icon-subtle"
              style={{
                marginLeft: '4px',
                padding: '5px 8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '6px',
                color: '#e2e8f0',
                cursor: 'pointer',
                fontSize: '12px',
              }}
              onClick={onOpenNewProject}
              title="Add New Project"
            >
              <Plus size={13} />
              <span>Project</span>
            </button>
          )}
        </div>

        {/* Session Selector */}
        <div className="selector-group">
          <label>Session:</label>
          <div className="custom-select session-select">
            <select
              value={currentSession?.id || ''}
              onChange={(e) => {
                const sess = sessions.find((s) => s.id === e.target.value);
                if (sess) onSelectSession(sess);
              }}
            >
              {sessions.length === 0 ? (
                <option value="">No active session</option>
              ) : (
                sessions.map((sess, idx) => (
                  <option key={sess.id} value={sess.id}>
                    Session #{sessions.length - idx} ({sess.id.slice(0, 8)})
                  </option>
                ))
              )}
            </select>
            <ChevronDown size={14} className="select-arrow" />
          </div>
        </div>

        <button className="btn-secondary btn-sm" onClick={onNewSession} title="Start fresh session">
          <Sparkles size={14} />
          <span>New Session</span>
        </button>
      </div>

      <div className="header-right">
        {/* Repo count pill */}
        <div className="repo-count-pill" title={`${projects.length} repository/project access in this organization`}>
          <FolderGit2 size={13} />
          <span>{projects.length} {projects.length === 1 ? 'Repo' : 'Repos'}</span>
        </div>

        {/* User Role Badge */}
        {currentUserRole && (
          <div className={getRoleBadgeClass(currentUserRole)} title={`Your role in ${currentOrg?.name || 'this organization'}`}>
            <ShieldCheck size={12} style={{ display: 'inline', marginRight: '4px' }} />
            <span>{currentUserRole}</span>
          </div>
        )}

        {getStatusBadge()}

        <button
          className={`btn-icon ${isLoading ? 'animate-spin' : ''}`}
          onClick={onRefresh}
          title="Refresh workspace status"
        >
          <RefreshCw size={15} />
        </button>

        <div className="divider-v"></div>

        {/* Dynamic User Profile Badge */}
        <div className="user-profile-badge" title={currentUser?.email || 'Logged in user'}>
          <div className="avatar-circle">
            <UserIcon size={14} />
          </div>
          <span className="user-email">{currentUser?.name || currentUser?.email || 'User'}</span>
        </div>
      </div>
    </header>
  );
};
