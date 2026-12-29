import { AnimatePresence, motion } from 'motion/react';
import React, { useState } from 'react';
import {
  FolderGit2,
  Plus,
  GitBranch,
  Trash2,
  ExternalLink,
  KeyRound,
  Check,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import type { Organization, Project, EnvVar } from '../api/client';

interface ProjectsPageProps {
  currentOrg: Organization | null;
  projects: Project[];
  currentProject: Project | null;
  onSelectProject: (proj: Project) => void;
  onCreateProject: (data: {
    name: string;
    slug: string;
    description?: string;
    repositoryUrl?: string;
    techStack?: any;
  }) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onLaunchWorkspace: (project: Project) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  currentOrg,
  projects,
  currentProject,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onLaunchWorkspace,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [techStack, setTechStack] = useState('Node.js, TypeScript');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Env vars modal state
  const [envModalProject, setEnvModalProject] = useState<Project | null>(null);
  const [envVars, setEnvVars] = useState<EnvVar[]>([]);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [envError, setEnvError] = useState<string | null>(null);
  const [isAddingEnv, setIsAddingEnv] = useState(false);

  const handleNameChange = (val: string) => {
    setName(val);
    setSlug(val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''));
    if (createError) setCreateError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setCreateError('Please enter a project name.');
      return;
    }
    if (!currentOrg) {
      setCreateError('No organization selected. Please select or create an organization first.');
      return;
    }

    const calculatedSlug = slug.trim() || trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'project';

    setIsSubmitting(true);
    setCreateError(null);
    try {
      await onCreateProject({
        name: trimmedName,
        slug: calculatedSlug,
        description: description.trim() || undefined,
        repositoryUrl: repoUrl.trim() || undefined,
        techStack: techStack.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setName('');
      setSlug('');
      setRepoUrl('');
      setDescription('');
      setShowCreateModal(false);
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create project. Please verify the project name is unique.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Env vars handling
  const openEnvModal = async (proj: Project) => {
    setEnvModalProject(proj);
    setEnvError(null);
    try {
      const vars = await api.getEnvVars(proj.id);
      setEnvVars(vars);
    } catch {
      setEnvVars([]);
    }
  };

  const handleAddEnv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!envModalProject || !newKey.trim()) return;
    setIsAddingEnv(true);
    setEnvError(null);
    try {
      const created = await api.createEnvVar(envModalProject.id, newKey.trim(), newVal.trim());
      setEnvVars((prev) => [...prev, created]);
      setNewKey('');
      setNewVal('');
    } catch (err: any) {
      setEnvError(err.message || 'Failed to save environment variable');
    } finally {
      setIsAddingEnv(false);
    }
  };

  const handleDeleteEnv = async (id: string) => {
    if (!envModalProject) return;
    setEnvError(null);
    try {
      await api.deleteEnvVar(envModalProject.id, id);
      setEnvVars((prev) => prev.filter((v) => v.id !== id));
    } catch (err: any) {
      setEnvError(err.message || 'Failed to delete variable');
    }
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects & Repository Hosting</h1>
          <p className="page-description">
            View hosted repositories, configure environment secrets, and launch Devin workspaces.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
          <Plus size={16} />
          <span>New Project</span>
        </button>
      </div>

      {/* Projects Cards Grid */}
      {projects.length === 0 ? (
        <div className="table-empty" style={{ padding: '48px 24px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px dashed rgba(255,255,255,0.1)' }}>
          <FolderGit2 size={40} style={{ color: '#64748b', margin: '0 auto 12px' }} />
          <h3 style={{ color: '#f1f5f9', fontSize: '18px', fontWeight: 600, marginBottom: '6px' }}>No projects in this organization yet</h3>
          <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '20px' }}>
            Create your first project repository to start collaborating with Devin AI.
          </p>
          <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
            <Plus size={16} />
            <span>Create First Project</span>
          </button>
        </div>
      ) : (
        <div className="cards-grid">
          {projects.map((proj) => {
            const isSelected = currentProject?.id === proj.id;
            return (
              <div key={proj.id} className={`project-card ${isSelected ? 'project-card-active' : ''}`}>
                <div className="project-card-header">
                  <div className="project-icon-badge">
                    <FolderGit2 size={20} className="project-icon" />
                  </div>
                  <div className="project-header-actions">
                    <button
                      className="btn-icon-subtle"
                      onClick={() => openEnvModal(proj)}
                      title="Manage Environment Secrets & Hosting Variables"
                    >
                      <KeyRound size={15} />
                    </button>
                    <button
                      className="btn-delete-card"
                      onClick={() => {
                        if (confirm(`Delete project ${proj.name}?`)) {
                          onDeleteProject(proj.id);
                        }
                      }}
                      title="Delete project"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <h3 className="project-name">{proj.name}</h3>
                <p className="project-description">
                  {proj.description || 'Autonomous development project managed with Devin.'}
                </p>

                {proj.repositoryUrl ? (
                  <div className="repo-link-row">
                    <GitBranch size={13} className="text-muted" />
                    <a
                      href={proj.repositoryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="repo-link font-mono"
                    >
                      {proj.repositoryUrl.replace('https://github.com/', '')}
                      <ExternalLink size={11} />
                    </a>
                  </div>
                ) : (
                  <div className="repo-link-row font-mono text-muted">
                    <GitBranch size={13} />
                    <span>Local Sandbox Workspace</span>
                  </div>
                )}

                {proj.techStack && Array.isArray(proj.techStack) && proj.techStack.length > 0 && (
                  <div className="tech-stack-row">
                    {proj.techStack.map((tech: string, i: number) => (
                      <span key={i} className="tech-pill">
                        {tech}
                      </span>
                    ))}
                  </div>
                )}

                <div className="project-card-footer">
                  <button
                    className={`btn-select-project ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelectProject(proj)}
                  >
                    {isSelected ? <Check size={14} /> : null}
                    <span>{isSelected ? 'Active Project' : 'Select'}</span>
                  </button>

                  <button
                    className="btn-launch-devin"
                    onClick={() => onLaunchWorkspace(proj)}
                    title="Launch Devin AI Workspace"
                  >
                    <Sparkles size={14} />
                    <span>Launch Agent</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      <AnimatePresence>{showCreateModal && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          <div className="modal-card">
            <h2 className="modal-title">Create New Project</h2>
            <p className="modal-subtitle">
              Set up a repository or sandbox for Devin in {currentOrg?.name || 'your organization'}.
            </p>

            {createError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '13px',
                marginBottom: '16px',
                lineHeight: 1.4,
              }}>
                {createError}
              </div>
            )}

            <form onSubmit={handleCreate} className="modal-form">
              <div className="form-group">
                <label>Project Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Microservices API"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label>Slug</label>
                <input
                  type="text"
                  placeholder="microservices-api"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>GitHub Repository URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://github.com/owner/repository"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Tech Stack (Comma-separated)</label>
                <input
                  type="text"
                  placeholder="Node.js, Express, React, PostgreSQL"
                  value={techStack}
                  onChange={(e) => setTechStack(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Description (Optional)</label>
                <textarea
                  placeholder="Briefly describe what this project builds..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Creating Project...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </motion.div>
      )}</AnimatePresence>

      {/* Environment Secrets Modal */}
      <AnimatePresence>{envModalProject && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          <div className="modal-card modal-wide">
            <h2 className="modal-title">
              Environment Variables — {envModalProject.name}
            </h2>
            <p className="modal-subtitle">
              Configure secrets, API keys, and runtime environment settings for this project.
            </p>

            {envError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '13px',
                marginBottom: '16px',
              }}>
                {envError}
              </div>
            )}

            <form onSubmit={handleAddEnv} className="env-add-row">
              <input
                type="text"
                placeholder="KEY (e.g. DATABASE_URL)"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase())}
                className="font-mono"
                required
              />
              <input
                type="text"
                placeholder="VALUE"
                value={newVal}
                onChange={(e) => setNewVal(e.target.value)}
                className="font-mono"
                required
              />
              <button type="submit" className="btn-primary btn-sm" disabled={isAddingEnv}>
                {isAddingEnv ? 'Adding...' : 'Add Key'}
              </button>
            </form>

            <div className="env-list-table">
              {envVars.length === 0 ? (
                <div className="table-empty">
                  <p>No environment variables defined yet.</p>
                </div>
              ) : (
                envVars.map((v) => (
                  <div key={v.id} className="env-item-row font-mono">
                    <span className="env-key">{v.key}</span>
                    <span className="env-equals">=</span>
                    <span className="env-val">••••••••••••</span>
                    <button
                      className="btn-icon-danger"
                      onClick={() => handleDeleteEnv(v.id)}
                      title="Delete variable"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setEnvModalProject(null)}
              >
                Close
              </button>
            </div>
          </div>
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
};
