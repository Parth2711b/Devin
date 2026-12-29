import { motion } from 'motion/react';
import React from 'react';
import {
  Bot,
  FolderGit2,
  Building2,
  Users,
  KeyRound,
  LogOut,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import type { Organization, Project, User } from '../api/client';

export type PageId = 'workspace' | 'projects' | 'orgs' | 'members' | 'auth';

interface SidebarProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  currentOrg: Organization | null;
  currentProject: Project | null;
  currentUser: User | null;
  currentUserRole?: string | null;
  repoCount?: number;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  currentOrg,
  currentProject,
  currentUser,
  currentUserRole = 'OWNER',
  repoCount = 0,
  onLogout,
}) => {
  const navItems = [
    { id: 'workspace' as PageId, label: 'Devin Workspace', icon: Bot, badge: 'Live' },
    { id: 'projects' as PageId, label: 'Projects & Repos', icon: FolderGit2, counter: repoCount },
    { id: 'orgs' as PageId, label: 'Organizations', icon: Building2 },
    { id: 'members' as PageId, label: 'Team & Members', icon: Users },
    { id: 'auth' as PageId, label: 'Auth & Profile', icon: KeyRound },
  ];

  const getRoleClass = (role?: string | null) => {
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
    <aside className="devin-sidebar">
      {/* Brand Header */}
      <div className="sidebar-brand">
        <div className="brand-logo-wrap">
          <Bot size={22} className="brand-logo-icon" />
          <span className="brand-pulse"></span>
        </div>
        <div className="brand-text-block">
          <span className="brand-title">Devin</span>
          <span className="brand-subtitle">AI Platform</span>
        </div>
      </div>

      {/* Workspace Context Card */}
      <div className="sidebar-context-card">
        <div className="context-row">
          <span className="context-label">Org:</span>
          <span className="context-value" title={currentOrg?.name || 'None'}>
            {currentOrg?.name || 'Select Org'}
          </span>
        </div>
        <div className="context-row">
          <span className="context-label">Project:</span>
          <span className="context-value" title={currentProject?.name || 'None'}>
            {currentProject?.name || 'Select Project'}
          </span>
        </div>
        <div className="context-row" style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <span className="context-label">Your Role:</span>
          <span className={getRoleClass(currentUserRole)} style={{ padding: '2px 8px', fontSize: '11px' }}>
            <ShieldCheck size={11} style={{ display: 'inline', marginRight: '3px' }} />
            {currentUserRole || 'DEVELOPER'}
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              title={item.label}
              aria-label={item.label}
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              {isActive && <motion.span layoutId="nav-pill" className="nav-pill" />}
              <Icon size={18} className="nav-icon" />
              <span className="nav-label">{item.label}</span>
              {item.badge && <span className="nav-badge">{item.badge}</span>}
              {typeof item.counter === 'number' && item.counter > 0 && (
                <span className="nav-counter" style={{ marginLeft: 'auto', background: 'rgba(255,255,255,0.08)', borderRadius: '10px', padding: '1px 7px', fontSize: '11px', color: '#94a3b8' }}>
                  {item.counter}
                </span>
              )}
              {isActive && <ChevronRight size={14} className="active-chevron" />}
            </button>
          );
        })}
      </nav>

      {/* Footer User Info */}
      <div className="sidebar-footer">
        <div className="footer-user-card">
          <div className="user-avatar-wrap">
            <span className="user-avatar-initial">
              {currentUser?.name?.[0] || currentUser?.email?.[0]?.toUpperCase() || 'U'}
            </span>
          </div>
          <div className="user-details-text">
            <span className="user-name">{currentUser?.name || currentUser?.email?.split('@')[0] || 'User'}</span>
            <span className="user-email-text">{currentUser?.email || 'user@example.com'}</span>
          </div>
          <button className="btn-logout" onClick={onLogout} title="Sign Out">
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
};
