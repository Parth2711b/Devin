import { useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FileCode } from 'lucide-react';

type Dir = { dirs: Map<string, Dir>; files: Map<string, string> };
const emptyDir = (): Dir => ({ dirs: new Map(), files: new Map() });

function build(paths: string[]) {
  const root = emptyDir();
  for (const path of paths) {
    const parts = path.split('/').filter((p) => p && p !== '.');
    const name = parts.pop();
    if (!name) continue;
    let dir = root;
    for (const part of parts) {
      if (!dir.dirs.has(part)) dir.dirs.set(part, emptyDir());
      dir = dir.dirs.get(part)!;
    }
    dir.files.set(name, path);
  }
  return root;
}

export function FileTree({ paths, onOpen }: { paths: string[]; onOpen: (path: string) => void }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const toggle = (key: string) => setClosed((old) => {
    const next = new Set(old);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const render = (dir: Dir, prefix: string) => (
    <ul className="file-tree">
      {[...dir.dirs].sort(([a], [b]) => a.localeCompare(b)).map(([name, child]) => {
        const key = `${prefix}${name}/`;
        const open = !closed.has(key);
        return (
          <li key={key}>
            <button aria-expanded={open} onClick={() => toggle(key)}>
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Folder size={15} /> {name}
            </button>
            {open && render(child, key)}
          </li>
        );
      })}
      {[...dir.files].sort(([a], [b]) => a.localeCompare(b)).map(([name, path]) => (
        <li key={path}>
          <button onClick={() => onOpen(path)} title="View latest change">
            <FileCode size={15} className="file-tree-file" /> {name}
          </button>
        </li>
      ))}
    </ul>
  );

  return render(build(paths), '');
}
