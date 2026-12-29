import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Bot, FolderGit2, Building2, Users, KeyRound, Plus } from 'lucide-react';
import type { PageId } from './Sidebar';

type Props = { onNavigate: (page: PageId) => void; onNewSession: () => void };

export function CommandMenu({ onNavigate, onNewSession }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);

  const commands = [
    { label: 'Open workspace', Icon: Bot, run: () => onNavigate('workspace') },
    { label: 'New session', Icon: Plus, run: () => { onNavigate('workspace'); onNewSession(); } },
    { label: 'Projects and repos', Icon: FolderGit2, run: () => onNavigate('projects') },
    { label: 'Organizations', Icon: Building2, run: () => onNavigate('orgs') },
    { label: 'Team members', Icon: Users, run: () => onNavigate('members') },
    { label: 'Profile', Icon: KeyRound, run: () => onNavigate('auth') },
  ].filter((c) => c.label.toLowerCase().includes(query.toLowerCase()));

  const show = (value: boolean) => { setOpen(value); setQuery(''); setIndex(0); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); show(!open); }
      if (e.key === 'Escape') show(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const pick = (i: number) => { const c = commands[i]; if (c) { show(false); c.run(); } };

  return (
    <>
      <button className="cmd-trigger" onClick={() => show(true)}>Commands <kbd>⌘K</kbd></button>
      <AnimatePresence>{open && (
        <motion.div exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="cmd-backdrop" onClick={() => show(false)}>
          <div className="cmd-panel" role="dialog" aria-label="Command menu" onClick={(e) => e.stopPropagation()}>
            <input autoFocus value={query} placeholder="Type a command" aria-label="Search commands"
              onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(Math.min(index + 1, commands.length - 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(Math.max(index - 1, 0)); }
                if (e.key === 'Enter') pick(index);
              }} />
            {commands.map((c, i) => (
              <button key={c.label} className={i === index ? 'cmd-item selected' : 'cmd-item'}
                onMouseEnter={() => setIndex(i)} onClick={() => pick(i)}>
                {i === index && <motion.span layoutId="cmd-pill" className="cmd-pill" />}
                <c.Icon size={16} /> {c.label}
              </button>
            ))}
            {commands.length === 0 && <p className="cmd-empty">No matching command</p>}
          </div>
        </motion.div>
      )}</AnimatePresence>
    </>
  );
}
