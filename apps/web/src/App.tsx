import React, { useState, useEffect, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import type { PageId } from './components/Sidebar';
import { Header } from './components/Header';
import { ChatPanel } from './components/ChatPanel';
import { WorkspacePanel } from './components/WorkspacePanel';
import { OrganizationsPage } from './pages/OrganizationsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { MembersPage } from './pages/MembersPage';
import { AuthPage } from './pages/AuthPage';
import { api } from './api/client';
import type { Organization, Project, Session, Message, FileChange, User } from './api/client';
import './App.css';
import { CommandMenu } from './components/CommandMenu';

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<PageId>('auth');
  const [savedPage] = useState(() => sessionStorage.getItem('devin.page') as PageId | null);
  const [pageRestored, setPageRestored] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('VIEWER');

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [currentOrg, setCurrentOrg] = useState<Organization | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSession, setCurrentSession] = useState<Session | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [fileChanges, setFileChanges] = useState<FileChange[]>([]);

  const [isAgentRunning, setIsAgentRunning] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthResolved, setIsAuthResolved] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const showError = (msg: string) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast(null), 5000);
  };

  // Helper to fetch user's active membership role in an organization
  const syncUserRole = useCallback(async (orgId: string, userId?: string) => {
    if (!userId) {
      setCurrentUserRole('VIEWER');
      return;
    }
    const members = await api.getMembers(orgId);
    const membership = members.find((member) => member.userId === userId);
    setCurrentUserRole(membership?.role ?? 'VIEWER');
  }, []);

  const loadDashboard = useCallback(async (user: User) => {
    setCurrentUser(user);
    setIsAgentRunning(false);
    const fetchedOrgs = await api.getOrgs();
    setOrgs(fetchedOrgs);
    setProjects([]);
    setCurrentProject(null);
    setSessions([]);
    setCurrentSession(null);
    setMessages([]);
    setFileChanges([]);

    if (fetchedOrgs.length === 0) {
      setCurrentOrg(null);
      setCurrentUserRole('VIEWER');
      setCurrentPage('orgs');
      return;
    }

    const org = fetchedOrgs[0];
    setCurrentOrg(org);
    await syncUserRole(org.id, user.id);

    const fetchedProjects = await api.getProjects(org.id);
    setProjects(fetchedProjects);
    if (fetchedProjects.length === 0) {
      setCurrentPage('projects');
      return;
    }

    const project = fetchedProjects.find((p) => p.id === sessionStorage.getItem('devin.project'));
    if (!project) {
      setCurrentPage('projects');
      return;
    }
    setCurrentProject(project);
    const fetchedSessions = await api.getSessions(project.id);
    setSessions(fetchedSessions);
    if (fetchedSessions.length === 0) {
      setIsAgentRunning(false);
      setCurrentPage('workspace');
      return;
    }

    const session = fetchedSessions[fetchedSessions.length - 1];
    setCurrentSession(session);
    setIsAgentRunning(session.status === 'RUNNING');
    const [msgs, files] = await Promise.all([
      api.getMessages(session.id),
      api.getFileChanges(session.id),
    ]);
    setMessages(msgs);
    setFileChanges(files);
    setCurrentPage('workspace');
  }, [syncUserRole]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        if (!api.getToken()) {
          setCurrentPage('auth');
          return;
        }
        const user = await api.getMe();
        if (active) await loadDashboard(user);
      } catch (err: unknown) {
        if (!active) return;
        api.clearToken();
        setCurrentUser(null);
        setCurrentPage('auth');
        showError(getErrorMessage(err, 'Your session expired. Please sign in again.'));
      } finally {
        if (active) {
          setIsLoading(false);
          setIsAuthResolved(true);
        }
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  // 2. Fetch session data
  const loadSessionData = useCallback(async (sessionId: string) => {
    try {
      const [msgs, files, sess] = await Promise.all([
        api.getMessages(sessionId),
        api.getFileChanges(sessionId),
        api.getSession(sessionId),
      ]);
      setMessages(msgs);
      setFileChanges(files);
      setCurrentSession(sess);
      setIsAgentRunning(sess.status === 'RUNNING');
    } catch (err: any) {
      console.error('Failed to load session data', err);
    }
  }, []);

  // Poll for updates every 1.5s while the agent is actively executing
  useEffect(() => {
    if (!isAgentRunning || !currentSession) return;
    const interval = setInterval(() => {
      loadSessionData(currentSession.id);
    }, 1500);
    return () => clearInterval(interval);
  }, [isAgentRunning, currentSession, loadSessionData]);

  // 3. Switch org
  const handleSelectOrg = async (org: Organization) => {
    setCurrentOrg(org);
    try {
      await syncUserRole(org.id, currentUser?.id);
      const projs = await api.getProjects(org.id);
      setProjects(projs);
      if (projs.length > 0) {
        await handleSelectProject(projs[0]);
      } else {
        setCurrentProject(null);
        setSessions([]);
        setCurrentSession(null);
        setMessages([]);
        setFileChanges([]);
        setCurrentPage('projects');
      }
    } catch (err: any) {
      showError(err.message);
    }
  };

  // 4. Create Org
  const handleCreateOrg = async (name: string, slug: string) => {
    try {
      const created = await api.createOrg(name, slug);
      setOrgs((prev) => [...prev, created]);
      await handleSelectOrg(created);
      setCurrentPage('projects');
    } catch (err: any) {
      showError(err.message);
      throw err;
    }
  };

  // 5. Delete Org
  const handleDeleteOrg = async (orgId: string) => {
    try {
      await api.deleteOrg(orgId);
      const remaining = orgs.filter((o) => o.id !== orgId);
      setOrgs(remaining);
      if (remaining.length > 0) {
        await handleSelectOrg(remaining[0]);
      } else {
        setCurrentOrg(null);
        setCurrentUserRole('VIEWER');
        setProjects([]);
        setCurrentProject(null);
        setSessions([]);
        setCurrentSession(null);
        setMessages([]);
        setFileChanges([]);
        setCurrentPage('orgs');
      }
    } catch (err: any) {
      showError(err.message);
    }
  };

  // 6. Switch project
  const handleSelectProject = async (proj: Project) => {
    setCurrentProject(proj);
    try {
      const sess = await api.getSessions(proj.id);
      setSessions(sess);
      if (sess.length > 0) {
        const lastSession = sess[sess.length - 1];
        setCurrentSession(lastSession);
        loadSessionData(lastSession.id);
      } else {
        setCurrentSession(null);
        setMessages([]);
        setFileChanges([]);
      }
    } catch (err: any) {
      showError(err.message);
    }
  };

  // 7. Create Project
  const handleCreateProject = async (data: {
    name: string;
    slug: string;
    description?: string;
    repositoryUrl?: string;
    techStack?: any;
  }) => {
    if (!currentOrg) {
      const msg = 'Please select or create an organization first.';
      showError(msg);
      throw new Error(msg);
    }
    try {
      const created = await api.createProject(currentOrg.id, data);
      setProjects((prev) => [...prev, created]);
      setCurrentProject(created);

      // Auto-initialize sandbox session so Devin is immediately ready
      try {
        const initSession = await api.createSession(created.id, 'Initial Sandbox Session');
        setSessions([initSession]);
        setCurrentSession(initSession);
        setMessages([]);
        setFileChanges([]);
      } catch (sessErr) {
        console.warn('Could not auto-create initial session', sessErr);
        await handleSelectProject(created);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to create project');
      throw err;
    }
  };

  // 8. Delete Project
  const handleDeleteProject = async (projectId: string) => {
    try {
      await api.deleteProject(projectId);
      const remaining = projects.filter((p) => p.id !== projectId);
      setProjects(remaining);
      if (remaining.length > 0) {
        handleSelectProject(remaining[0]);
      }
    } catch (err: any) {
      showError(err.message);
    }
  };

  // 9. Switch session
  const handleSelectSession = (sess: Session) => {
    setCurrentSession(sess);
    loadSessionData(sess.id);
  };

  useEffect(() => {
    if (!isAuthResolved || !currentUser) return;
    if (!pageRestored) {
      setPageRestored(true);
      if (savedPage && savedPage !== 'auth') setCurrentPage(savedPage);
      return;
    }
    sessionStorage.setItem('devin.page', currentPage);
  }, [isAuthResolved, currentUser, currentPage, pageRestored, savedPage]);

  useEffect(() => {
    if (currentProject) sessionStorage.setItem('devin.project', currentProject.id);
  }, [currentProject]);

  // 10. Create new session
  const handleNewSession = async () => {
    if (!currentProject) return;
    try {
      setIsLoading(true);
      const newSession = await api.createSession(
        currentProject.id,
        `Task Session ${sessions.length + 1}`,
      );
      setSessions((prev) => [...prev, newSession]);
      setCurrentSession(newSession);
      setMessages([]);
      setFileChanges([]);
      setCurrentPage('workspace');
    } catch (err: any) {
      showError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // 11. Send prompt to agent
  const handleSendPrompt = async (prompt: string) => {
    let session = currentSession;

    // Auto-create session if none selected
    if (!session) {
      if (currentProject) {
        try {
          setIsLoading(true);
          session = await api.createSession(
            currentProject.id,
            `Task Session ${sessions.length + 1}`,
          );
          setSessions((prev) => [...prev, session!]);
          setCurrentSession(session);
        } catch (err: any) {
          showError(`Failed to auto-create session: ${err.message}`);
          return;
        } finally {
          setIsLoading(false);
        }
      } else {
        showError('No active project found. Please select or create a project first.');
        return;
      }
    }

    setIsAgentRunning(true);

    const tempUserMsg: Message = {
      id: `temp-${Date.now()}`,
      sessionId: session.id,
      role: 'USER',
      summaryText: prompt,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      await api.sendPrompt(session.id, prompt);
      await loadSessionData(session.id);
    } catch (err: any) {
      const errText = err.message || 'Execution error';
      showError(`Execution error: ${errText}`);
      const systemErrorMsg: Message = {
        id: `err-${Date.now()}`,
        sessionId: session.id,
        role: 'SYSTEM',
        summaryText: `Error: ${errText}`,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, systemErrorMsg]);
      await loadSessionData(session.id);
    } finally {
      setIsAgentRunning(false);
    }
  };

  // 12. Stop running agent task
  const handleStopAgent = async () => {
    if (!currentSession) return;
    try {
      await api.stopSession(currentSession.id);
      setIsAgentRunning(false);
      await loadSessionData(currentSession.id);
    } catch (err: any) {
      showError(err.message || 'Failed to stop agent execution');
    }
  };

  const handleLogout = () => {
    api.clearToken();
    sessionStorage.removeItem('devin.project');
    sessionStorage.removeItem('devin.page');
    setCurrentUser(null);
    setCurrentUserRole('VIEWER');
    setOrgs([]);
    setCurrentOrg(null);
    setProjects([]);
    setCurrentProject(null);
    setSessions([]);
    setCurrentSession(null);
    setMessages([]);
    setFileChanges([]);
    setCurrentPage('auth');
  };

  const handleLoginSuccess = async (user: User) => {
    setIsLoading(true);
    try {
      await loadDashboard(user);
    } catch (err: unknown) {
      api.clearToken();
      setCurrentUser(null);
      setCurrentPage('auth');
      throw err instanceof Error ? err : new Error(getErrorMessage(err, 'Unable to load your dashboard.'));
    } finally {
      setIsLoading(false);
      setIsAuthResolved(true);
    }
  };

  if (!isAuthResolved) {
    return <main className="auth-loading-screen">Loading Devin...</main>;
  }

  if (!currentUser) {
    return (
      <div className="auth-shell">
        {errorToast && (
          <div className="toast-error">
            <span>{errorToast}</span>
            <button onClick={() => setErrorToast(null)}>×</button>
          </div>
        )}
        <AuthPage
          currentUser={null}
          onLoginSuccess={handleLoginSuccess}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  return (
    <div className="devin-platform-root">
      {errorToast && (
        <div className="toast-error">
          <span>{errorToast}</span>
          <button onClick={() => setErrorToast(null)}>×</button>
        </div>
      )}

      <CommandMenu onNavigate={(page) => setCurrentPage(page)} onNewSession={handleNewSession} />

      {/* Primary Sidebar Navigation */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={(page) => setCurrentPage(page)}
        currentOrg={currentOrg}
        currentProject={currentProject}
        currentUser={currentUser}
        currentUserRole={currentUserRole}
        repoCount={projects.length}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div className="platform-content-view">
        {/* Top Header */}
        <Header
          orgs={orgs}
          currentOrg={currentOrg}
          onSelectOrg={handleSelectOrg}
          projects={projects}
          currentProject={currentProject}
          onSelectProject={handleSelectProject}
          sessions={sessions}
          currentSession={currentSession}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          isLoading={isLoading}
          onRefresh={() => currentSession && loadSessionData(currentSession.id)}
          currentUser={currentUser}
          currentUserRole={currentUserRole}
          onOpenNewProject={() => setCurrentPage('projects')}
        />

        {/* Dynamic Page Rendering */}
        <div className="page-body-scrollable">
          {currentPage === 'workspace' && (
            <main className="devin-workspace-layout">
              {/* Left Pane: Reasoning & Prompting */}
              <div className="pane-left">
                <ChatPanel
                  messages={messages}
                  isAgentRunning={isAgentRunning}
                  onSendPrompt={handleSendPrompt}
                  onStopAgent={handleStopAgent}
                />
              </div>

              {/* Right Pane: Live Preview, Diff Viewer, Sandbox Terminal, Files Tree */}
              <div className="pane-right">
                <WorkspacePanel
                  fileChanges={fileChanges}
                  messages={messages}
                  sessionId={currentSession?.id || ''}
                  currentProject={currentProject}
                  currentUser={currentUser}
                />
              </div>
            </main>
          )}

          {currentPage === 'projects' && (
            <ProjectsPage
              currentOrg={currentOrg}
              projects={projects}
              currentProject={currentProject}
              onSelectProject={handleSelectProject}
              onCreateProject={handleCreateProject}
              onDeleteProject={handleDeleteProject}
              onLaunchWorkspace={(p) => {
                handleSelectProject(p);
                setCurrentPage('workspace');
              }}
            />
          )}

          {currentPage === 'orgs' && (
            <OrganizationsPage
              orgs={orgs}
              currentOrg={currentOrg}
              onSelectOrg={handleSelectOrg}
              onCreateOrg={handleCreateOrg}
              onDeleteOrg={handleDeleteOrg}
              onNavigateToProjects={() => setCurrentPage('projects')}
            />
          )}

          {currentPage === 'members' && (
            <MembersPage
              currentOrg={currentOrg}
              currentUser={currentUser}
              currentUserRole={currentUserRole}
              onRefreshOrg={() => currentOrg && handleSelectOrg(currentOrg)}
            />
          )}

          {currentPage === 'auth' && (
            <AuthPage
              currentUser={currentUser}
              currentOrg={currentOrg}
              currentUserRole={currentUserRole}
              orgCount={orgs.length}
              repoCount={projects.length}
              onLoginSuccess={handleLoginSuccess}
              onLogout={handleLogout}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default App;
